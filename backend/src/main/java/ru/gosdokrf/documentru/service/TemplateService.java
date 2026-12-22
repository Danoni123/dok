package ru.gosdokrf.documentru.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.gosdokrf.documentru.dto.Dtos;
import ru.gosdokrf.documentru.model.DocumentStatus;
import ru.gosdokrf.documentru.model.DocumentTemplate;
import ru.gosdokrf.documentru.model.User;
import ru.gosdokrf.documentru.model.UserDocument;
import ru.gosdokrf.documentru.repo.DocumentTemplateRepository;
import ru.gosdokrf.documentru.repo.UserDocumentRepository;
import ru.gosdokrf.documentru.web.ApiException;

import java.io.InputStream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class TemplateService {

    public static final List<String> CATEGORY_ORDER = List.of(
            "Договоры",
            "Кадровые документы",
            "Заявления и обращения",
            "Претензии и иски",
            "Доверенности и расписки",
            "Акты и расчёты"
    );

    /** Шаблоны, содержимое которых автоматически обновляется из открытого репозитория. */
    public static final Set<String> REMOTE_SLUGS = Set.of("dogovor-okazaniya-uslug", "akt-vypolnennyh-rabot");

    private final DocumentTemplateRepository templateRepository;
    private final UserDocumentRepository userDocumentRepository;
    private final ObjectMapper objectMapper;

    public TemplateService(DocumentTemplateRepository templateRepository,
                           UserDocumentRepository userDocumentRepository,
                           ObjectMapper objectMapper) {
        this.templateRepository = templateRepository;
        this.userDocumentRepository = userDocumentRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public int bootstrapFromCatalog() {
        try (InputStream in = new ClassPathResource("templates/catalog.json").getInputStream()) {
            JsonNode root = objectMapper.readTree(in);
            JsonNode templates = root.path("templates");
            int count = 0;
            for (JsonNode node : templates) {
                String slug = node.path("slug").asText();
                DocumentTemplate entity = templateRepository.findBySlug(slug).orElseGet(DocumentTemplate::new);
                boolean existingRemote = entity.getId() != null && entity.getRemoteSyncedAt() != null && REMOTE_SLUGS.contains(slug);
                entity.setSlug(slug);
                entity.setTitle(node.path("title").asText());
                entity.setCategory(node.path("category").asText());
                entity.setDescription(node.path("description").asText());
                entity.setLegalBasis(node.path("legalBasis").asText());
                entity.setSourceName(node.path("sourceName").asText());
                entity.setSourceUrl(node.path("sourceUrl").asText());
                entity.setLicense(node.path("license").asText());
                entity.setInstructions(node.path("instructions").asText());
                entity.setFieldsJson(objectMapper.writeValueAsString(node.path("fields")));
                if (!existingRemote) {
                    entity.setRawContent(node.path("rawContent").asText());
                }
                entity.setActive(true);
                templateRepository.save(entity);
                count++;
            }
            return count;
        } catch (Exception ex) {
            throw new IllegalStateException("Не удалось загрузить каталог шаблонов", ex);
        }
    }

    public List<Dtos.TemplateCard> list(String category, String q) {
        String query = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        return templateRepository.findAllByActiveTrueOrderByUseCountDescTitleAsc().stream()
                .filter(t -> category == null || category.isBlank() || t.getCategory().equals(category))
                .filter(t -> query.isEmpty() || (t.getTitle() + " " + t.getDescription() + " " + t.getCategory() + " " + t.getLegalBasis())
                        .toLowerCase(Locale.ROOT).contains(query))
                .sorted(Comparator
                        .comparingInt((DocumentTemplate t) -> categoryIndex(t.getCategory()))
                        .thenComparing(DocumentTemplate::getTitle))
                .map(this::toCard)
                .toList();
    }

    public List<Dtos.FacetItem> categories() {
        List<DocumentTemplate> all = templateRepository.findAllByActiveTrueOrderByUseCountDescTitleAsc();
        List<Dtos.FacetItem> result = new ArrayList<>();
        for (String category : CATEGORY_ORDER) {
            long count = all.stream().filter(t -> t.getCategory().equals(category)).count();
            if (count > 0) {
                result.add(new Dtos.FacetItem(category, category, count));
            }
        }
        return result;
    }

    public DocumentTemplate requireEntity(String slug) {
        return templateRepository.findBySlug(slug)
                .filter(DocumentTemplate::isActive)
                .orElseThrow(() -> ApiException.notFound("Шаблон не найден"));
    }

    public Dtos.TemplateDetail detail(String slug) {
        DocumentTemplate t = requireEntity(slug);
        List<Dtos.FieldDef> fields = parseFields(t.getFieldsJson());
        Map<String, String> defaults = TemplateRenderer.defaultValues(fields);
        String preview = TemplateRenderer.render(t.getRawContent(), defaults, fields);
        return new Dtos.TemplateDetail(t.getId(), t.getSlug(), t.getTitle(), t.getCategory(), t.getDescription(),
                t.getLegalBasis(), t.getSourceName(), t.getSourceUrl(), t.getLicense(), t.getUseCount(),
                t.getRemoteSyncedAt() != null, t.getUpdatedAt(), fields, t.getRawContent(), preview, t.getInstructions());
    }

    public Dtos.RenderResponse render(String slug, Map<String, String> providedFields) {
        DocumentTemplate t = requireEntity(slug);
        List<Dtos.FieldDef> fields = parseFields(t.getFieldsJson());
        Map<String, String> values = new LinkedHashMap<>();
        Map<String, String> provided = providedFields == null ? Map.of() : providedFields;
        for (Dtos.FieldDef def : fields) {
            if (provided.containsKey(def.key())) {
                values.put(def.key(), provided.get(def.key()));
            } else {
                values.put(def.key(), defaultFor(def));
            }
        }
        String content = TemplateRenderer.render(t.getRawContent(), values, fields);
        List<String> missing = TemplateRenderer.missingRequired(fields, values);
        return new Dtos.RenderResponse(content, missing, fields.size() - missing.size(), fields.size());
    }

    @Transactional
    public UserDocument useTemplate(String slug, User user) {
        DocumentTemplate t = requireEntity(slug);
        List<Dtos.FieldDef> fields = parseFields(t.getFieldsJson());
        Map<String, String> defaults = TemplateRenderer.defaultValues(fields);
        String content = TemplateRenderer.render(t.getRawContent(), defaults, fields);

        UserDocument doc = new UserDocument();
        doc.setUser(user);
        doc.setTemplate(t);
        doc.setTemplateSlug(t.getSlug());
        doc.setTemplateTitle(t.getTitle());
        doc.setSourceLabel("Шаблон «" + t.getTitle() + "»");
        doc.setTitle(t.getTitle());
        doc.setContent(content);
        doc.setFieldsJson(writeJson(defaults));
        doc.setStatus(DocumentStatus.DRAFT);
        doc.setFavorite(false);
        doc.setManualEdited(false);
        t.setUseCount(t.getUseCount() + 1);
        templateRepository.save(t);
        return userDocumentRepository.save(doc);
    }

    @Transactional
    public void updateRemoteContent(String slug, String rawContent, Instant syncedAt) {
        templateRepository.findBySlug(slug).ifPresent(t -> {
            t.setRawContent(rawContent);
            t.setRemoteSyncedAt(syncedAt);
            templateRepository.save(t);
        });
    }

    public List<Dtos.FieldDef> parseFields(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<>() {
            });
        } catch (Exception ex) {
            return List.of();
        }
    }

    public Map<String, String> parseFieldValues(String json) {
        if (json == null || json.isBlank()) {
            return new LinkedHashMap<>();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<LinkedHashMap<String, String>>() {
            });
        } catch (Exception ex) {
            return new LinkedHashMap<>();
        }
    }

    public String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value == null ? Map.of() : value);
        } catch (Exception ex) {
            throw new IllegalStateException("Ошибка сериализации данных", ex);
        }
    }

    public String defaultFor(Dtos.FieldDef def) {
        String v = def.defaultValue();
        if (v == null) {
            return "";
        }
        if ("today".equalsIgnoreCase(v)) {
            return java.time.LocalDate.now().toString();
        }
        return v;
    }

    private int categoryIndex(String category) {
        int idx = CATEGORY_ORDER.indexOf(category);
        return idx < 0 ? 999 : idx;
    }

    private Dtos.TemplateCard toCard(DocumentTemplate t) {
        int fieldCount = parseFields(t.getFieldsJson()).size();
        return new Dtos.TemplateCard(t.getId(), t.getSlug(), t.getTitle(), t.getCategory(), t.getDescription(),
                t.getLegalBasis(), t.getSourceName(), t.getSourceUrl(), t.getLicense(), t.getUseCount(),
                fieldCount, t.getRemoteSyncedAt() != null, t.getUpdatedAt());
    }
}
