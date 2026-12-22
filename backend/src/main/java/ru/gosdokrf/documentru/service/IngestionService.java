package ru.gosdokrf.documentru.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.UriUtils;
import ru.gosdokrf.documentru.model.LegalDocument;
import ru.gosdokrf.documentru.model.Source;
import ru.gosdokrf.documentru.model.SyncLog;
import ru.gosdokrf.documentru.model.SyncStatus;
import ru.gosdokrf.documentru.repo.DocumentTemplateRepository;
import ru.gosdokrf.documentru.repo.LegalDocumentRepository;
import ru.gosdokrf.documentru.repo.SourceRepository;
import ru.gosdokrf.documentru.repo.SyncLogRepository;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class IngestionService {

    private static final Logger log = LoggerFactory.getLogger(IngestionService.class);

    public static final String SOURCE_PRAVO = "pravo-gov";
    public static final String SOURCE_TEMPLATES = "github-cc0-templates";

    private static final Pattern HTML_TAG = Pattern.compile("<[^>]+>");
    private static final Pattern AUTHORITY_DATE = Pattern.compile("^(.+?)\\s+от\\s+\\d{1,2}[./]\\d{1,2}[./]\\d{2,4}");
    private static final Pattern INLINE_PAYMENT = Pattern.compile("\\{\\{ПОРЯДОК_ОПЛАТЫ[^}]*}}");
    private static final Pattern ANGLE_URL = Pattern.compile("<(https?://[^>]+)>");
    private static final Pattern MD_HEADER = Pattern.compile("^#{1,6}\\s*");
    private static final Pattern MD_BULLET = Pattern.compile("^(\\s*)[-*]\\s+");
    private static final Pattern HR = Pattern.compile("^\\s*---+\\s*$");
    private static final Pattern TABLE_SEPARATOR = Pattern.compile("^:?-{2,}:?$");

    private static final List<BlockConfig> BLOCKS = List.of(
            new BlockConfig("president", 100),
            new BlockConfig("government", 100),
            new BlockConfig("assembly", 30),
            new BlockConfig("federal_authorities", 100),
            new BlockConfig("court", 30),
            new BlockConfig("subjects", 100),
            new BlockConfig("international", 30),
            new BlockConfig("un_securitycouncil", 10)
    );

    private static final Map<String, List<String>> TOPIC_KEYWORDS = new LinkedHashMap<>();

    static {
        TOPIC_KEYWORDS.put("Налоги и сборы", List.of("налог", "ндфл", "усн", "акциз", "страховых взносов", "сбора", "налогооблож"));
        TOPIC_KEYWORDS.put("Труд и занятость", List.of("трудов", "работник", "работодател", "занятост", "заработн", "оплаты труда", "отпуск", "увольнен", "охране труда"));
        TOPIC_KEYWORDS.put("Бизнес и закупки", List.of("закупк", "контракт", "предпринимател", "малого и среднего", "лиценз", "акционерн", "ограниченной ответственностью", "банкрот", "конкуренц", "реклам", "торговл", "потребител"));
        TOPIC_KEYWORDS.put("Жильё и ЖКХ", List.of("жилищ", "жилого", "жкх", "коммунальн", "капитальн ремонт", "ипотек", "долевого строительств", "градостроитель", "земельн", "недвижим", "аренд"));
        TOPIC_KEYWORDS.put("Семья и дети", List.of("семь", "семей", "детей", "ребен", "материнск", "пособи", "опек", "алимент", "многодетн", "брак"));
        TOPIC_KEYWORDS.put("Социальная сфера", List.of("пенси", "социальн", "льгот", "инвалид", "безработ", "ветеран", "социального обслуживания", "социальных выплат"));
        TOPIC_KEYWORDS.put("Здравоохранение", List.of("здоров", "медицин", "лекарств", "санитарн", "вакцин", "здравоохран", "медицинск"));
        TOPIC_KEYWORDS.put("Образование и наука", List.of("образован", "школ", "вуз", "науков", "научн", "студент", "воспита", "аттестац"));
        TOPIC_KEYWORDS.put("Цифровые технологии", List.of("информац", "персональных данных", "связи", "интернет", "цифров", "электронн", "искусственного интеллекта", "информационн"));
        TOPIC_KEYWORDS.put("Транспорт и дороги", List.of("транспорт", "дорожн", "автомобильн", "воздушн", "перевоз", "водител", "дорожного движения", "железнодорожн", "морск"));
        TOPIC_KEYWORDS.put("Экология и природа", List.of("эколог", "окружающей среды", "лес", "водн", "недр", "животн", "рыболов", "климат", "отход", "природн"));
        TOPIC_KEYWORDS.put("Оборона и безопасность", List.of("оборон", "безопасност", "военн", "вооружен", "оружи", "полици", "границ", "чрезвычайн", "пожарн", "терроризм", "мобилизац"));
        TOPIC_KEYWORDS.put("Культура и спорт", List.of("культур", "спорт", "туризм", "наследи", "кино", "библиотек", "физической культуры"));
        TOPIC_KEYWORDS.put("Госуслуги и власть", List.of("государственн", "муниципальн", "государственной служб", "госуслуг", "административн", "надзор", "контрол", "противодейств", "коррупц"));
        TOPIC_KEYWORDS.put("Миграция", List.of("миграц", "гражданств", "иностранных граждан", "вида на жительство", "разрешении на временное проживание", "патент", "беженц"));
    }

    private final PravoClient pravoClient;
    private final SourceRepository sourceRepository;
    private final LegalDocumentRepository legalDocumentRepository;
    private final DocumentTemplateRepository templateRepository;
    private final SyncLogRepository syncLogRepository;
    private final TemplateService templateService;
    private final ObjectMapper objectMapper;
    private final String templatesRepoRawBase;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(10))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    private final AtomicBoolean running = new AtomicBoolean(false);
    private volatile String currentTrigger;
    private volatile Map<String, String> cachedTypes;
    private volatile Map<String, String> cachedAuthorities;

    public IngestionService(PravoClient pravoClient,
                            SourceRepository sourceRepository,
                            LegalDocumentRepository legalDocumentRepository,
                            DocumentTemplateRepository templateRepository,
                            SyncLogRepository syncLogRepository,
                            TemplateService templateService,
                            ObjectMapper objectMapper,
                            @org.springframework.beans.factory.annotation.Value("${app.templates.repo-raw-base:https://raw.githubusercontent.com/capysta2016/samozanyaty-docs-templates/main}")
                            String templatesRepoRawBase) {
        this.pravoClient = pravoClient;
        this.sourceRepository = sourceRepository;
        this.legalDocumentRepository = legalDocumentRepository;
        this.templateRepository = templateRepository;
        this.syncLogRepository = syncLogRepository;
        this.templateService = templateService;
        this.objectMapper = objectMapper;
        this.templatesRepoRawBase = templatesRepoRawBase.endsWith("/") ? templatesRepoRawBase.substring(0, templatesRepoRawBase.length() - 1) : templatesRepoRawBase;
    }

    public boolean isRunning() {
        return running.get();
    }

    public String getCurrentTrigger() {
        return currentTrigger;
    }

    public boolean needsInitialSync() {
        return legalDocumentRepository.count() < 50 || syncLogRepository.findFirstByOrderByStartedAtDesc()
                .map(l -> l.getStatus() != SyncStatus.SUCCESS && l.getStatus() != SyncStatus.PARTIAL)
                .orElse(true);
    }

    @Async
    public void syncAllAsync(String trigger) {
        try {
            syncAll(trigger);
        } catch (Exception ex) {
            log.error("Фоновая синхронизация завершилась ошибкой", ex);
        }
    }

    @Scheduled(fixedDelayString = "${app.sync.interval-ms:21600000}", initialDelayString = "${app.sync.initial-delay-ms:20000}")
    public void scheduledSync() {
        boolean stale = syncLogRepository.findFirstByOrderByStartedAtDesc()
                .map(l -> l.getStatus() != SyncStatus.SUCCESS && l.getStatus() != SyncStatus.PARTIAL
                        || l.getStartedAt().isBefore(Instant.now().minusSeconds(5 * 3600)))
                .orElse(true);
        if (stale) {
            syncAll("schedule");
        }
    }

    public SyncLog syncAll(String trigger) {
        if (!running.compareAndSet(false, true)) {
            return null;
        }
        currentTrigger = trigger;
        SyncLog runLog = new SyncLog();
        runLog.setSourceCode("all");
        runLog.setTriggerType(trigger);
        runLog.setStartedAt(Instant.now());
        runLog.setStatus(SyncStatus.RUNNING);
        runLog = syncLogRepository.save(runLog);

        int inserted = 0;
        int updated = 0;
        int processedBlocks = 0;
        int templatesUpdated = 0;
        List<String> errors = new ArrayList<>();
        Source pravoSource = sourceRepository.findByCode(SOURCE_PRAVO).orElse(null);
        Source templateSource = sourceRepository.findByCode(SOURCE_TEMPLATES).orElse(null);

        try {
            Map<String, String> typeNames = loadTypeNames();
            Map<String, String> authorityNames = loadAuthorityNames();

            if (pravoSource == null) {
                errors.add("Источник «pravo-gov» не настроен");
            } else {
                for (BlockConfig config : BLOCKS) {
                    try {
                        PravoClient.DocumentPage page = pravoClient.fetchDocuments(config.block(), config.pageSize());
                        int[] counts = ingestPage(page, pravoSource, config.block(), typeNames, authorityNames);
                        inserted += counts[0];
                        updated += counts[1];
                        processedBlocks++;
                        log.info("Синхронизирован блок {}: добавлено {}, обновлено {}", config.block(), counts[0], counts[1]);
                    } catch (Exception ex) {
                        String message = "Блок " + config.block() + ": " + ex.getMessage();
                        log.warn("Ошибка синхронизации: {}", message);
                        errors.add(message);
                    }
                }
                Instant finished = Instant.now();
                if (processedBlocks > 0) {
                    pravoSource.setLastStatus(errors.isEmpty() ? "SUCCESS" : "PARTIAL");
                    pravoSource.setLastMessage("Обработано блоков: " + processedBlocks + " из " + BLOCKS.size()
                            + ", добавлено " + inserted + ", обновлено " + updated
                            + (errors.isEmpty() ? "" : ". Замечания: " + String.join("; ", errors)));
                } else {
                    pravoSource.setLastStatus("FAILED");
                    pravoSource.setLastMessage("Не удалось получить данные ни по одному блоку. " + String.join("; ", errors));
                }
                pravoSource.setLastSyncedAt(finished);
                sourceRepository.save(pravoSource);
            }

            // Автоматическое обновление открытых шаблонов (CC0) из GitHub
            if (templateSource != null) {
                List<String> templateErrors = new ArrayList<>();
                try {
                    templatesUpdated += syncRemoteTemplates(Instant.now(), templateErrors);
                    templateSource.setLastSyncedAt(Instant.now());
                    if (templateErrors.isEmpty()) {
                        templateSource.setLastStatus("SUCCESS");
                        templateSource.setLastMessage("Автоматически обновлено шаблонов: " + templatesUpdated + " из " + TemplateService.REMOTE_SLUGS.size());
                    } else {
                        templateSource.setLastStatus("PARTIAL");
                        templateSource.setLastMessage("Обновлено шаблонов: " + templatesUpdated + ". " + String.join("; ", templateErrors));
                        errors.addAll(templateErrors);
                    }
                } catch (Exception ex) {
                    templateSource.setLastSyncedAt(Instant.now());
                    templateSource.setLastStatus("FAILED");
                    templateSource.setLastMessage("Ошибка обновления шаблонов: " + ex.getMessage());
                    errors.add("Шаблоны: " + ex.getMessage());
                }
                sourceRepository.save(templateSource);
            }

            runLog.setInsertedCount(inserted);
            runLog.setUpdatedCount(updated);
            if (processedBlocks == 0) {
                runLog.setStatus(SyncStatus.FAILED);
            } else if (!errors.isEmpty()) {
                runLog.setStatus(SyncStatus.PARTIAL);
            } else {
                runLog.setStatus(SyncStatus.SUCCESS);
            }
            String summary = "Официальные акты: добавлено " + inserted + ", обновлено " + updated
                    + ". Шаблоны (CC0): обновлено " + templatesUpdated + ".";
            if (!errors.isEmpty()) {
                summary += " Замечания: " + String.join("; ", errors);
            }
            runLog.setMessage(summary);
            return runLog;
        } catch (Exception ex) {
            log.error("Критическая ошибка синхронизации", ex);
            runLog.setStatus(SyncStatus.FAILED);
            runLog.setInsertedCount(inserted);
            runLog.setUpdatedCount(updated);
            runLog.setMessage("Критическая ошибка: " + ex.getMessage());
            if (pravoSource != null) {
                pravoSource.setLastStatus("FAILED");
                pravoSource.setLastMessage(ex.getMessage());
                pravoSource.setLastSyncedAt(Instant.now());
                sourceRepository.save(pravoSource);
            }
            return runLog;
        } finally {
            runLog.setFinishedAt(Instant.now());
            if (runLog.getInsertedCount() == 0 && runLog.getUpdatedCount() == 0) {
                runLog.setInsertedCount(inserted);
                runLog.setUpdatedCount(updated);
            }
            syncLogRepository.save(runLog);
            currentTrigger = null;
            running.set(false);
        }
    }

    private int[] ingestPage(PravoClient.DocumentPage page, Source source, String block,
                             Map<String, String> typeNames, Map<String, String> authorityNames) {
        int inserted = 0;
        int updated = 0;
        if (page == null || page.items() == null) {
            return new int[]{0, 0};
        }
        for (PravoClient.DocumentItem item : page.items()) {
            if (item.eoNumber() == null || item.eoNumber().isBlank()) {
                continue;
            }
            String eo = item.eoNumber().trim();
            String complex = cleanHtml(item.complexName());
            String title = firstLine(complex);
            if (title.isBlank()) {
                title = cleanHtml(item.title());
            }
            if (title.isBlank()) {
                title = "Документ № " + eo;
            }
            String summary = cleanHtml(item.name());
            summary = stripQuotes(summary);
            if (summary.isBlank()) {
                String[] lines = complex.split("\n");
                summary = lines.length > 1 ? stripQuotes(lines[1].replace("\n", " ").trim()) : "";
            }
            String docType = typeNames.get(item.documentTypeId());
            if (docType == null || docType.isBlank()) {
                docType = inferDocType(title);
            }
            String authority = authorityNames.get(item.signatoryAuthorityId());
            if (authority == null || authority.isBlank()) {
                authority = inferAuthority(title, docType);
            }
            String pdfUrl = pravoClient.getBaseUrl() + "/File/Pdf?eoNumber=" + UriUtils.encodeQueryParam(eo, StandardCharsets.UTF_8);
            String sourceUrl = pravoClient.getBaseUrl() + "/document/" + UriUtils.encodePathSegment(eo, StandardCharsets.UTF_8);
            String topics = detectTopics(title + " " + summary);

            LegalDocument doc = legalDocumentRepository.findBySourceIdAndExternalId(source.getId(), eo).orElse(null);
            boolean isNew = doc == null;
            if (isNew) {
                doc = new LegalDocument();
                doc.setSource(source);
                doc.setExternalId(eo);
            }
            doc.setEoNumber(eo);
            doc.setDocType(limit(docType, 180));
            doc.setTitle(title);
            doc.setSummary(summary);
            doc.setAuthority(limit(authority, 500));
            doc.setNumber(limit(item.number() == null ? "" : item.number().trim(), 120));
            doc.setBlock("live".equals(block) ? inferBlock(title, docType) : block);
            doc.setDocumentDate(parseDate(item.documentDate()));
            doc.setPublishDate(parseDate(item.publishDateShort()));
            doc.setJdRegNumber(limit(item.jdRegNumber() == null ? "" : item.jdRegNumber().trim(), 80));
            doc.setJdRegDate(parseDate(item.jdRegDate()));
            doc.setPagesCount(item.pagesCount());
            doc.setPdfSize(item.pdfFileLength());
            doc.setOfficialPdfUrl(pdfUrl);
            doc.setSourceUrl(sourceUrl);
            doc.setTopics(topics);
            legalDocumentRepository.save(doc);
            if (isNew) {
                inserted++;
            } else {
                updated++;
            }
        }
        return new int[]{inserted, updated};
    }

    /**
     * Live-поиск по официальному порталу: результаты сразу сохраняются в локальную базу.
     * Возвращает количество обработанных документов.
     */
    public synchronized int liveSearch(String query, Source source) {
        Map<String, String> typeNames = loadTypeNames();
        Map<String, String> authorityNames = loadAuthorityNames();
        PravoClient.DocumentPage page = pravoClient.searchByName(query, 30);
        int[] counts = ingestPage(page, source, "live", typeNames, authorityNames);
        return counts[0] + counts[1];
    }

    private Map<String, String> loadTypeNames() {
        Map<String, String> cached = cachedTypes;
        if (cached != null) {
            return cached;
        }
        Map<String, String> map = new HashMap<>();
        try {
            for (PravoClient.RefItem item : pravoClient.fetchDocumentTypes()) {
                if (item.id() != null) {
                    map.put(item.id(), item.name());
                }
            }
            if (!map.isEmpty()) {
                cachedTypes = map;
            }
        } catch (Exception ex) {
            log.warn("Не удалось загрузить справочник видов документов: {}", ex.getMessage());
        }
        return map;
    }

    private Map<String, String> loadAuthorityNames() {
        Map<String, String> cached = cachedAuthorities;
        if (cached != null) {
            return cached;
        }
        Map<String, String> map = new HashMap<>();
        try {
            for (PravoClient.RefItem item : pravoClient.fetchSignatoryAuthorities()) {
                if (item.id() != null) {
                    map.put(item.id(), item.name());
                }
            }
            if (!map.isEmpty()) {
                cachedAuthorities = map;
            }
        } catch (Exception ex) {
            log.warn("Не удалось загрузить справочник принявших органов: {}", ex.getMessage());
        }
        return map;
    }

    private static String inferBlock(String title, String docType) {
        String t = title.toLowerCase(Locale.ROOT);
        if (t.startsWith("указ президента российской федерации") || t.startsWith("распоряжение президента российской федерации")) {
            return "president";
        }
        if (t.startsWith("постановление правительства российской федерации") || t.startsWith("распоряжение правительства российской федерации")) {
            return "government";
        }
        if (t.startsWith("федеральный закон") || t.startsWith("федеральный конституционный закон")
                || t.startsWith("постановление государственной думы") || t.startsWith("постановление совета федерации")
                || t.startsWith("закон российской федерации о поправке")) {
            return "assembly";
        }
        if (t.startsWith("постановление конституционного суда") || t.startsWith("определение конституционного суда")) {
            return "court";
        }
        if (t.startsWith("резолюция совета безопасности")) {
            return "un_securitycouncil";
        }
        if (t.startsWith("соглашение") || t.startsWith("договор") || "Международный договор".equals(docType)) {
            return "international";
        }
        if (t.startsWith("приказ") || t.startsWith("правила") || t.startsWith("положение")) {
            return "federal_authorities";
        }
        return "subjects";
    }

    private int syncRemoteTemplates(Instant now, List<String> errors) {
        Map<String, String> remotes = new LinkedHashMap<>();
        remotes.put("dogovor-okazaniya-uslug", "contracts/uslug.md");
        remotes.put("akt-vypolnennyh-rabot", "acts/vypolnennyh-rabot.md");
        int updated = 0;
        for (Map.Entry<String, String> entry : remotes.entrySet()) {
            try {
                String url = templatesRepoRawBase + "/" + entry.getValue();
                HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                        .timeout(Duration.ofSeconds(20))
                        .header("User-Agent", "DocumentRU/1.0 (+https://document.ru)")
                        .GET().build();
                HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                if (response.statusCode() != 200 || response.body() == null || response.body().isBlank()) {
                    errors.add("Не удалось получить " + entry.getValue() + " (HTTP " + response.statusCode() + ")");
                    continue;
                }
                String cleaned = cleanMarkdown(response.body());
                if (cleaned.length() < 300) {
                    errors.add("Получен слишком короткий шаблон " + entry.getValue());
                    continue;
                }
                templateService.updateRemoteContent(entry.getKey(), cleaned, now);
                updated++;
            } catch (Exception ex) {
                errors.add("Ошибка загрузки " + entry.getValue() + ": " + ex.getMessage());
            }
        }
        return updated;
    }

    // ---------- helpers ----------

    static String cleanMarkdown(String md) {
        List<String> lines = new ArrayList<>();
        for (String raw : md.replace("\r\n", "\n").split("\n", -1)) {
            String line = raw.stripTrailing();
            if (line.startsWith(">")) {
                continue;
            }
            if (HR.matcher(line).matches()) {
                lines.add("");
                continue;
            }
            String trimmed = line.trim();
            if (trimmed.startsWith("|") && trimmed.endsWith("|") && trimmed.length() > 1) {
                String[] rawCells = trimmed.substring(1, trimmed.length() - 1).split("\\|", -1);
                List<String> cells = new ArrayList<>();
                boolean separator = true;
                for (String c : rawCells) {
                    String cell = c.trim();
                    cells.add(cell);
                    if (!(cell.isEmpty() || TABLE_SEPARATOR.matcher(cell).matches())) {
                        separator = false;
                    }
                }
                if (separator) {
                    continue;
                }
                while (!cells.isEmpty() && cells.get(cells.size() - 1).isEmpty()) {
                    cells.remove(cells.size() - 1);
                }
                List<String> cleanedCells = new ArrayList<>();
                for (String c : cells) {
                    cleanedCells.add(c.replace("**", ""));
                }
                String joined = String.join("        ", cleanedCells).stripTrailing();
                if (!joined.isBlank()) {
                    lines.add(joined);
                }
                continue;
            }
            line = MD_HEADER.matcher(line).replaceFirst("");
            line = line.replace("**", "").replace("`", "");
            line = MD_BULLET.matcher(line).replaceFirst("$1• ");
            line = INLINE_PAYMENT.matcher(line).replaceAll("{{ПОРЯДОК_ОПЛАТЫ}}");
            line = ANGLE_URL.matcher(line).replaceAll("$1");
            lines.add(line);
        }
        StringBuilder sb = new StringBuilder();
        int blankRun = 0;
        for (String l : lines) {
            if (l.isBlank()) {
                blankRun++;
                if (blankRun > 1) {
                    continue;
                }
                sb.append("\n");
            } else {
                blankRun = 0;
                sb.append(l).append("\n");
            }
        }
        return sb.toString().trim() + "\n";
    }

    static String cleanHtml(String value) {
        if (value == null) {
            return "";
        }
        String s = value.replaceAll("(?i)<br\\s*/?>", "\n");
        s = HTML_TAG.matcher(s).replaceAll(" ");
        s = s.replace("&quot;", "\"")
                .replace("&laquo;", "«")
                .replace("&raquo;", "»")
                .replace("&nbsp;", " ")
                .replace("&#39;", "'")
                .replace("&apos;", "'")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&amp;", "&");
        StringBuilder sb = new StringBuilder();
        for (String line : s.split("\n")) {
            String norm = line.replace('\u00a0', ' ').replaceAll("[ \\t\\x0B\\f\\r]+", " ").trim();
            sb.append(norm).append("\n");
        }
        return sb.toString().trim();
    }

    private static String firstLine(String text) {
        if (text == null) {
            return "";
        }
        int idx = text.indexOf('\n');
        String first = idx >= 0 ? text.substring(0, idx) : text;
        return first.trim();
    }

    private static String stripQuotes(String value) {
        if (value == null) {
            return "";
        }
        String s = value.trim();
        while (s.length() >= 2 && ((s.startsWith("\"") && s.endsWith("\"")) || (s.startsWith("«") && s.endsWith("»")))) {
            s = s.substring(1, s.length() - 1).trim();
        }
        return s.replaceAll("\\s+", " ");
    }

    private static String limit(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max);
    }

    static LocalDate parseDate(String value) {
        if (value == null) {
            return null;
        }
        String s = value.trim();
        if (s.length() < 10) {
            return null;
        }
        try {
            return LocalDate.parse(s.substring(0, 10));
        } catch (DateTimeParseException ex) {
            return null;
        }
    }

    private static String inferDocType(String title) {
        String t = title.toLowerCase(Locale.ROOT);
        String[][] rules = {
                {"федеральный конституционный закон", "Федеральный конституционный закон"},
                {"федеральный закон", "Федеральный закон"},
                {"закон российской федерации о поправке", "Закон РФ о поправке к Конституции РФ"},
                {"указ президента", "Указ Президента Российской Федерации"},
                {"распоряжение президента", "Распоряжение Президента Российской Федерации"},
                {"постановление правительства", "Постановление Правительства Российской Федерации"},
                {"распоряжение правительства", "Распоряжение Правительства Российской Федерации"},
                {"постановление совета федерации", "Постановление Совета Федерации"},
                {"постановление государственной думы", "Постановление Государственной Думы"},
                {"постановление конституционного суда", "Постановление Конституционного Суда РФ"},
                {"определение конституционного суда", "Определение Конституционного Суда РФ"},
                {"резолюция совета безопасности", "Резолюция Совета Безопасности ООН"},
                {"соглашение", "Международный договор"},
                {"договор", "Международный договор"},
                {"приказ", "Приказ"},
                {"постановление", "Постановление"},
                {"распоряжение", "Распоряжение"},
                {"решение", "Решение"},
                {"закон", "Закон"},
                {"правила", "Правила"}
        };
        for (String[] rule : rules) {
            if (t.startsWith(rule[0])) {
                return rule[1];
            }
        }
        int idx = t.indexOf(" от ");
        String guess = idx > 0 ? title.substring(0, idx).trim() : title.length() <= 60 ? title : "Нормативный правовой акт";
        return guess.isEmpty() ? "Нормативный правовой акт" : guess;
    }

    private static String inferAuthority(String title, String docType) {
        String t = title.toLowerCase(Locale.ROOT);
        if (t.startsWith("указ президента") || t.startsWith("распоряжение президента")) {
            return "Президент Российской Федерации";
        }
        if (t.startsWith("постановление правительства") || t.startsWith("распоряжение правительства")) {
            return "Правительство Российской Федерации";
        }
        if (t.startsWith("федеральный закон") || t.startsWith("федеральный конституционный закон") || t.startsWith("закон российской федерации о поправке")) {
            return "Федеральное Собрание Российской Федерации";
        }
        if (t.startsWith("постановление государственной думы")) {
            return "Государственная Дума Федерального Собрания Российской Федерации";
        }
        if (t.startsWith("постановление совета федерации")) {
            return "Совет Федерации Федерального Собрания Российской Федерации";
        }
        if (t.startsWith("постановление конституционного суда") || t.startsWith("определение конституционного суда")) {
            return "Конституционный Суд Российской Федерации";
        }
        if (t.startsWith("резолюция совета безопасности")) {
            return "Совет Безопасности ООН";
        }
        Matcher m = AUTHORITY_DATE.matcher(title);
        if (m.find()) {
            String prefix = m.group(1).trim();
            if (docType != null && !docType.isBlank() && prefix.toLowerCase(Locale.ROOT).startsWith(docType.toLowerCase(Locale.ROOT))) {
                String rest = prefix.substring(docType.length()).trim();
                if (!rest.isEmpty()) {
                    return Character.toUpperCase(rest.charAt(0)) + rest.substring(1);
                }
            }
            return prefix;
        }
        return "Официальный опубликователь";
    }

    static String detectTopics(String text) {
        String lower = text == null ? "" : text.toLowerCase(Locale.ROOT).replace('ё', 'е');
        List<Map.Entry<String, Integer>> hits = new ArrayList<>();
        for (Map.Entry<String, List<String>> entry : TOPIC_KEYWORDS.entrySet()) {
            int score = 0;
            for (String kw : entry.getValue()) {
                if (lower.contains(kw.replace('ё', 'е'))) {
                    score++;
                }
            }
            if (score > 0) {
                hits.add(Map.entry(entry.getKey(), score));
            }
        }
        hits.sort((a, b) -> Integer.compare(b.getValue(), a.getValue()));
        StringBuilder sb = new StringBuilder();
        hits.stream().limit(3).forEach(e -> sb.append(',').append(e.getKey()));
        if (sb.length() > 0) {
            sb.append(',');
        }
        return sb.toString();
    }

    private record BlockConfig(String block, int pageSize) {
    }
}
