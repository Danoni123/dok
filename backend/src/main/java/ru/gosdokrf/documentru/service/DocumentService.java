package ru.gosdokrf.documentru.service;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.gosdokrf.documentru.dto.Dtos;
import ru.gosdokrf.documentru.model.DocumentStatus;
import ru.gosdokrf.documentru.model.LegalDocument;
import ru.gosdokrf.documentru.model.Source;
import ru.gosdokrf.documentru.model.User;
import ru.gosdokrf.documentru.model.UserDocument;
import ru.gosdokrf.documentru.repo.LegalDocumentRepository;
import ru.gosdokrf.documentru.repo.SourceRepository;
import ru.gosdokrf.documentru.repo.UserDocumentRepository;
import ru.gosdokrf.documentru.web.ApiException;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class DocumentService {

    public static final Map<String, String> BLOCK_LABELS = new LinkedHashMap<>();

    static {
        BLOCK_LABELS.put("president", "Президент РФ");
        BLOCK_LABELS.put("government", "Правительство РФ");
        BLOCK_LABELS.put("assembly", "Федеральное Собрание");
        BLOCK_LABELS.put("federal_authorities", "Федеральные органы власти");
        BLOCK_LABELS.put("court", "Конституционный Суд РФ");
        BLOCK_LABELS.put("subjects", "Региональные акты");
        BLOCK_LABELS.put("international", "Международные договоры");
        BLOCK_LABELS.put("un_securitycouncil", "Совет Безопасности ООН");
        BLOCK_LABELS.put("live", "Найдено на официальном портале");
    }

    private static final int MAX_FULL_TEXT = 400_000;

    private final LegalDocumentRepository legalDocumentRepository;
    private final SourceRepository sourceRepository;
    private final UserDocumentRepository userDocumentRepository;
    private final IngestionService ingestionService;
    private final PravoClient pravoClient;
    private final OcrService ocrService;
    private final NamedParameterJdbcTemplate jdbc;

    public DocumentService(LegalDocumentRepository legalDocumentRepository,
                           SourceRepository sourceRepository,
                           UserDocumentRepository userDocumentRepository,
                           IngestionService ingestionService,
                           PravoClient pravoClient,
                           OcrService ocrService,
                           NamedParameterJdbcTemplate jdbc) {
        this.legalDocumentRepository = legalDocumentRepository;
        this.sourceRepository = sourceRepository;
        this.userDocumentRepository = userDocumentRepository;
        this.ingestionService = ingestionService;
        this.pravoClient = pravoClient;
        this.ocrService = ocrService;
        this.jdbc = jdbc;
    }

    public record SearchQuery(
            String q, String type, String block, String topic, String authority,
            LocalDate dateFrom, LocalDate dateTo, String sort, int page, int size, boolean live
    ) {
    }

    public Dtos.DocumentSearchResponse search(SearchQuery query) {
        String liveMessage = null;
        boolean liveUsed = false;
        if (query.live() && query.q() != null && query.q().length() >= 3) {
            Source source = sourceRepository.findByCode(IngestionService.SOURCE_PRAVO).orElse(null);
            if (source != null) {
                try {
                    int found = ingestionService.liveSearch(query.q(), source);
                    liveUsed = true;
                    liveMessage = found > 0
                            ? "Официальный портал publication.pravo.gov.ru: найдено и добавлено в каталог документов — " + found + "."
                            : "Официальный портал не вернул документов по этому запросу.";
                } catch (Exception ex) {
                    liveMessage = "Не удалось выполнить поиск на официальном портале: " + ex.getMessage();
                }
            }
        }

        Where where = buildWhere(query, null);
        Long total = jdbc.queryForObject("SELECT count(*) FROM legal_documents d" + where.sql, where.params, Long.class);
        long totalElements = total == null ? 0 : total;
        int totalPages = (int) Math.ceil(totalElements / (double) query.size());
        int offset = query.page() * query.size();
        String order = orderBy(query);
        String select = "SELECT d.id, d.eo_number, d.doc_type, d.title, d.summary, d.authority, d.number, " +
                "d.document_date, d.publish_date, d.block, d.topics, d.pages_count, " +
                "(d.full_text IS NOT NULL AND length(d.full_text) > 0) AS has_full_text, " +
                "s.code AS source_code, s.name AS source_name " +
                "FROM legal_documents d JOIN sources s ON s.id = d.source_id" + where.sql + order +
                " LIMIT :limit OFFSET :offset";
        where.params.addValue("limit", query.size()).addValue("offset", offset);
        List<Dtos.DocumentCard> items = jdbc.query(select, where.params, (rs, rowNum) -> mapCard(rs));

        Dtos.Facets facets = new Dtos.Facets(
                facetTypes(query),
                facetBlocks(query),
                facetTopics(query),
                facetAuthorities(query)
        );
        return new Dtos.DocumentSearchResponse(items, query.page(), query.size(), totalElements, totalPages, facets, liveUsed, liveMessage);
    }

    public Dtos.DocumentDetail detail(UUID id) {
        LegalDocument d = requireDoc(id);
        return toDetail(d);
    }

    @Transactional
    public Dtos.DocumentTextResponse fullText(UUID id) {
        LegalDocument doc = requireDoc(id);
        if (doc.getFullText() != null && !doc.getFullText().isBlank()) {
            return new Dtos.DocumentTextResponse(doc.getId(), doc.getFullText(), doc.getFullText().length(), true, null);
        }
        if (doc.getEoNumber() == null || doc.getEoNumber().isBlank()) {
            return new Dtos.DocumentTextResponse(doc.getId(), "", 0, false, "Для этого документа не указан номер официального опубликования.");
        }
        try {
            byte[] pdf = pravoClient.downloadPdf(doc.getEoNumber());
            String extracted = obtainPdfText(pdf, doc.getPagesCount());
            if (extracted == null || extracted.length() < 30) {
                return new Dtos.DocumentTextResponse(doc.getId(), "", 0, false,
                        "Не удалось распознать текст официального PDF (сканированная копия низкого качества). Откройте оригинал PDF или загрузите копию для ручного редактирования.");
            }
            if (extracted.length() > MAX_FULL_TEXT) {
                extracted = extracted.substring(0, MAX_FULL_TEXT) + "\n\n[…текст сокращён для отображения. Полная версия — в официальном PDF…]";
            }
            doc.setFullText(extracted);
            doc.setFullTextLoadedAt(Instant.now());
            legalDocumentRepository.save(doc);
            return new Dtos.DocumentTextResponse(doc.getId(), extracted, extracted.length(), true, null);
        } catch (PravoClient.PravoException ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, ex.getMessage());
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Не удалось обработать официальный PDF: " + ex.getMessage());
        }
    }

    public byte[] officialPdf(UUID id) {
        LegalDocument doc = requireDoc(id);
        if (doc.getEoNumber() == null || doc.getEoNumber().isBlank()) {
            throw ApiException.notFound("Оригинальный PDF для документа не предусмотрен");
        }
        try {
            return pravoClient.downloadPdf(doc.getEoNumber());
        } catch (PravoClient.PravoException ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, ex.getMessage());
        }
    }

    @Transactional
    public UserDocument copyForEditing(UUID id, User user) {
        LegalDocument doc = requireDoc(id);
        String body = doc.getFullText();
        boolean extracted = body != null && !body.isBlank();
        if (!extracted && doc.getEoNumber() != null && !doc.getEoNumber().isBlank()) {
            try {
                byte[] pdf = pravoClient.downloadPdf(doc.getEoNumber());
                String text = obtainPdfText(pdf, doc.getPagesCount());
                if (text != null && text.length() >= 30) {
                    body = text.length() > MAX_FULL_TEXT ? text.substring(0, MAX_FULL_TEXT) : text;
                    doc.setFullText(body);
                    doc.setFullTextLoadedAt(Instant.now());
                    legalDocumentRepository.save(doc);
                    extracted = true;
                }
            } catch (Exception ignored) {
                // Ниже будет сформирована копия с метаданными и ссылкой на официальный источник.
            }
        }

        StringBuilder content = new StringBuilder();
        content.append(doc.getTitle()).append("\n\n");
        if (doc.getSummary() != null && !doc.getSummary().isBlank() && !doc.getTitle().contains(doc.getSummary())) {
            content.append(doc.getSummary()).append("\n\n");
        }
        content.append("Официальный источник: ").append(doc.getSourceUrl() == null ? "—" : doc.getSourceUrl()).append("\n");
        if (doc.getPublishDate() != null) {
            content.append("Дата официального опубликования: ").append(doc.getPublishDate()).append("\n");
        }
        if (doc.getJdRegNumber() != null && !doc.getJdRegNumber().isBlank()) {
            content.append("Регистрация в Минюсте России: № ").append(doc.getJdRegNumber());
            if (doc.getJdRegDate() != null) {
                content.append(" от ").append(doc.getJdRegDate());
            }
            content.append("\n");
        }
        content.append("\n");
        if (extracted) {
            content.append(body);
        } else {
            content.append("Текст официального документа в формате PDF доступен по ссылке: ")
                    .append(doc.getOfficialPdfUrl() == null ? doc.getSourceUrl() : doc.getOfficialPdfUrl()).append("\n\n")
                    .append("Автоматически распознать текст сканированной копии не удалось. ")
                    .append("Вы можете изложить содержание документа ниже и отредактировать его по своему усмотрению.");
        }

        UserDocument userDoc = new UserDocument();
        userDoc.setUser(user);
        userDoc.setSourceDocumentId(doc.getId());
        userDoc.setSourceLabel("Копия официального акта · № " + doc.getEoNumber());
        userDoc.setTitle(limit(copyTitle(doc), 290));
        userDoc.setContent(content.toString());
        userDoc.setFieldsJson("{}");
        userDoc.setStatus(DocumentStatus.DRAFT);
        userDoc.setFavorite(false);
        userDoc.setManualEdited(true);
        return userDocumentRepository.save(userDoc);
    }

    private String copyTitle(LegalDocument doc) {
        StringBuilder sb = new StringBuilder();
        sb.append(doc.getDocType() == null || doc.getDocType().isBlank() ? "Официальный документ" : doc.getDocType());
        if (doc.getNumber() != null && !doc.getNumber().isBlank()) {
            sb.append(" № ").append(doc.getNumber());
        }
        if (doc.getSummary() != null && !doc.getSummary().isBlank()) {
            sb.append(" — ").append(doc.getSummary());
        }
        return sb.toString();
    }

    /** Извлекает текст из PDF: сначала текстовый слой (PDFBox), при его отсутствии — OCR сканированной копии. */
    private String obtainPdfText(byte[] pdf, Integer pagesHint) throws Exception {
        String text = extractPdfText(pdf);
        if (text != null && text.length() >= 30) {
            return text;
        }
        String ocr = ocrService.recognize(pdf, pagesHint);
        return ocr == null ? "" : ocr;
    }

    private String extractPdfText(byte[] pdf) throws Exception {
        try (PDDocument pd = Loader.loadPDF(pdf)) {
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            stripper.setLineSeparator("\n");
            String raw = stripper.getText(pd);
            if (raw == null) {
                return "";
            }
            String text = raw.replace("\r\n", "\n").replace('\r', '\n')
                    .replace('\u00a0', ' ')
                    .replace("\u00ad", "")
                    .replace("\f", "\n\n");
            StringBuilder sb = new StringBuilder(text.length());
            int blank = 0;
            for (String line : text.split("\n", -1)) {
                String norm = line.replaceAll("[ \\t]+$", "").replaceAll("^[ \\t]+", "");
                if (norm.isBlank()) {
                    blank++;
                    if (blank > 2) {
                        continue;
                    }
                    sb.append("\n");
                } else {
                    blank = 0;
                    sb.append(norm).append("\n");
                }
            }
            return sb.toString().trim();
        }
    }

    private LegalDocument requireDoc(UUID id) {
        return legalDocumentRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Документ не найден"));
    }

    private Dtos.DocumentDetail toDetail(LegalDocument d) {
        return new Dtos.DocumentDetail(
                d.getId(), d.getEoNumber(), d.getDocType(), d.getTitle(), d.getSummary(), d.getAuthority(),
                d.getNumber(), d.getDocumentDate(), d.getPublishDate(), d.getBlock(), parseTopics(d.getTopics()),
                d.getPagesCount(), d.getPdfSize(), d.getJdRegNumber(), d.getJdRegDate(),
                d.getSource().getCode(), d.getSource().getName(), d.getSourceUrl(), d.getOfficialPdfUrl(),
                "/api/documents/" + d.getId() + "/pdf",
                d.getFullText() != null && !d.getFullText().isBlank(), d.getFullTextLoadedAt(), d.getCreatedAt()
        );
    }

    private Dtos.DocumentCard mapCard(ResultSet rs) throws SQLException {
        return new Dtos.DocumentCard(
                rs.getObject("id", UUID.class),
                rs.getString("eo_number"),
                rs.getString("doc_type"),
                rs.getString("title"),
                rs.getString("summary"),
                rs.getString("authority"),
                rs.getString("number"),
                rs.getObject("document_date", LocalDate.class),
                rs.getObject("publish_date", LocalDate.class),
                rs.getString("block"),
                parseTopics(rs.getString("topics")),
                (Integer) rs.getObject("pages_count"),
                rs.getString("source_code"),
                rs.getString("source_name"),
                rs.getBoolean("has_full_text")
        );
    }

    private List<String> parseTopics(String topics) {
        if (topics == null || topics.isBlank()) {
            return List.of();
        }
        List<String> result = new ArrayList<>();
        for (String t : topics.split(",")) {
            String v = t.trim();
            if (!v.isEmpty()) {
                result.add(v);
            }
        }
        return result;
    }

    private Where buildWhere(SearchQuery query, String exclude) {
        Where w = new Where();
        if (query.q() != null && !query.q().isBlank()) {
            w.sql.append(" AND (to_tsvector('russian', coalesce(d.title, '') || ' ' || coalesce(d.summary, '') || ' ' || " +
                    "coalesce(d.authority, '') || ' ' || coalesce(d.number, '') || ' ' || coalesce(d.full_text, '')) " +
                    "@@ websearch_to_tsquery('russian', :q) OR lower(coalesce(d.title, '') || ' ' || coalesce(d.summary, '') || ' ' || " +
                    "coalesce(d.authority, '') || ' ' || coalesce(d.number, '')) LIKE :likeQuery)");
            w.params.addValue("q", query.q());
            w.params.addValue("likeQuery", "%" + query.q().toLowerCase(Locale.ROOT) + "%");
        }
        if (query.type() != null && !"type".equals(exclude)) {
            w.sql.append(" AND d.doc_type = :type");
            w.params.addValue("type", query.type());
        }
        if (query.block() != null && !"block".equals(exclude)) {
            w.sql.append(" AND d.block = :block");
            w.params.addValue("block", query.block());
        }
        if (query.topic() != null && !"topic".equals(exclude)) {
            w.sql.append(" AND d.topics LIKE :topicLike");
            w.params.addValue("topicLike", "%," + query.topic() + ",%");
        }
        if (query.authority() != null && !"authority".equals(exclude)) {
            w.sql.append(" AND d.authority = :authority");
            w.params.addValue("authority", query.authority());
        }
        if (query.dateFrom() != null) {
            w.sql.append(" AND d.document_date >= :dateFrom");
            w.params.addValue("dateFrom", query.dateFrom());
        }
        if (query.dateTo() != null) {
            w.sql.append(" AND d.document_date <= :dateTo");
            w.params.addValue("dateTo", query.dateTo());
        }
        return w;
    }

    private String orderBy(SearchQuery query) {
        String sort = query.sort() == null ? "newest" : query.sort();
        if ("oldest".equals(sort)) {
            return " ORDER BY d.document_date ASC NULLS LAST, d.publish_date ASC NULLS LAST, d.created_at DESC";
        }
        if ("title".equals(sort)) {
            return " ORDER BY lower(d.title) ASC";
        }
        if (query.q() != null && !query.q().isBlank()) {
            return " ORDER BY ts_rank(to_tsvector('russian', coalesce(d.title, '') || ' ' || coalesce(d.summary, '') || ' ' || " +
                    "coalesce(d.authority, '') || ' ' || coalesce(d.number, '') || ' ' || coalesce(d.full_text, '')), " +
                    "websearch_to_tsquery('russian', :q)) DESC, d.document_date DESC NULLS LAST, d.publish_date DESC NULLS LAST, d.created_at DESC";
        }
        return " ORDER BY d.document_date DESC NULLS LAST, d.publish_date DESC NULLS LAST, d.created_at DESC";
    }

    private List<Dtos.FacetItem> facetTypes(SearchQuery query) {
        Where w = buildWhere(query, "type");
        String sql = "SELECT d.doc_type AS value, count(*) AS cnt FROM legal_documents d" + w.sql +
                " AND d.doc_type IS NOT NULL AND d.doc_type <> '' GROUP BY d.doc_type ORDER BY cnt DESC, value ASC LIMIT 18";
        return jdbc.query(sql, w.params, (rs, i) -> new Dtos.FacetItem(rs.getString("value"), rs.getString("value"), rs.getLong("cnt")));
    }

    private List<Dtos.FacetItem> facetBlocks(SearchQuery query) {
        Where w = buildWhere(query, "block");
        String sql = "SELECT d.block AS value, count(*) AS cnt FROM legal_documents d" + w.sql +
                " AND d.block IS NOT NULL AND d.block <> '' GROUP BY d.block ORDER BY cnt DESC, value ASC";
        List<Dtos.FacetItem> items = jdbc.query(sql, w.params, (rs, i) -> {
            String value = rs.getString("value");
            return new Dtos.FacetItem(value, BLOCK_LABELS.getOrDefault(value, value), rs.getLong("cnt"));
        });
        items.sort((a, b) -> Integer.compare(blockOrder(a.value()), blockOrder(b.value())));
        return items;
    }

    private List<Dtos.FacetItem> facetTopics(SearchQuery query) {
        Where w = buildWhere(query, "topic");
        String sql = "SELECT t.topic AS value, count(*) AS cnt FROM legal_documents d " +
                "CROSS JOIN LATERAL unnest(string_to_array(btrim(d.topics, ','), ',')) AS t(topic)" + w.sql +
                " AND t.topic <> '' GROUP BY t.topic ORDER BY cnt DESC, value ASC LIMIT 18";
        return jdbc.query(sql, w.params, (rs, i) -> new Dtos.FacetItem(rs.getString("value"), rs.getString("value"), rs.getLong("cnt")));
    }

    private List<Dtos.FacetItem> facetAuthorities(SearchQuery query) {
        Where w = buildWhere(query, "authority");
        String sql = "SELECT d.authority AS value, count(*) AS cnt FROM legal_documents d" + w.sql +
                " AND d.authority IS NOT NULL AND d.authority <> '' AND d.authority <> 'Официальный опубликователь' " +
                "GROUP BY d.authority ORDER BY cnt DESC, value ASC LIMIT 30";
        return jdbc.query(sql, w.params, (rs, i) -> new Dtos.FacetItem(rs.getString("value"), rs.getString("value"), rs.getLong("cnt")));
    }

    private int blockOrder(String block) {
        List<String> order = List.of("president", "government", "assembly", "federal_authorities", "court", "subjects", "international", "un_securitycouncil", "live");
        int idx = order.indexOf(block);
        return idx < 0 ? 999 : idx;
    }

    public static LocalDate parseDateParam(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException ex) {
            throw ApiException.badRequest("Некорректная дата. Используйте формат ГГГГ-ММ-ДД");
        }
    }

    private static String limit(String value, int max) {
        if (value == null) {
            return "";
        }
        return value.length() <= max ? value : value.substring(0, max);
    }

    private static class Where {
        final StringBuilder sql = new StringBuilder(" WHERE 1=1");
        final MapSqlParameterSource params = new MapSqlParameterSource();
    }
}
