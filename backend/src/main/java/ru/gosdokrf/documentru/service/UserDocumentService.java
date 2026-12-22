package ru.gosdokrf.documentru.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.gosdokrf.documentru.dto.Dtos;
import ru.gosdokrf.documentru.model.DocumentStatus;
import ru.gosdokrf.documentru.model.DocumentTemplate;
import ru.gosdokrf.documentru.model.User;
import ru.gosdokrf.documentru.model.UserDocument;
import ru.gosdokrf.documentru.repo.UserDocumentRepository;
import ru.gosdokrf.documentru.web.ApiException;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class UserDocumentService {

    private final UserDocumentRepository repository;
    private final TemplateService templateService;

    public UserDocumentService(UserDocumentRepository repository, TemplateService templateService) {
        this.repository = repository;
        this.templateService = templateService;
    }

    public List<Dtos.UserDocumentSummary> list(User user, String status, Boolean favorite, String q) {
        String query = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        List<Dtos.UserDocumentSummary> result = new ArrayList<>();
        for (UserDocument d : repository.findByUserIdOrderByUpdatedAtDesc(user.getId())) {
            if (status != null && !status.isBlank()) {
                try {
                    if (d.getStatus() != DocumentStatus.valueOf(status.toUpperCase(Locale.ROOT))) {
                        continue;
                    }
                } catch (IllegalArgumentException ex) {
                    throw ApiException.badRequest("Некорректный статус документа");
                }
            }
            if (favorite != null && d.isFavorite() != favorite) {
                continue;
            }
            if (!query.isEmpty()
                    && !(safe(d.getTitle()).toLowerCase(Locale.ROOT).contains(query)
                    || safe(d.getContent()).toLowerCase(Locale.ROOT).contains(query))) {
                continue;
            }
            result.add(toSummary(d));
        }
        return result;
    }

    public Dtos.UserDocumentsSummary summary(User user) {
        UUID userId = user.getId();
        long total = repository.countByUserId(userId);
        long drafts = repository.countByUserIdAndStatus(userId, DocumentStatus.DRAFT);
        long ready = repository.countByUserIdAndStatus(userId, DocumentStatus.READY);
        long favorites = repository.countByUserIdAndFavoriteTrue(userId);
        return new Dtos.UserDocumentsSummary(total, drafts, ready, favorites);
    }

    @Transactional
    public Dtos.UserDocumentDetail create(User user, Dtos.CreateUserDocumentRequest request) {
        String title = request == null ? null : request.title();
        String content = request == null || request.content() == null ? "" : request.content();
        UserDocument doc = new UserDocument();
        doc.setUser(user);
        doc.setTitle(title == null || title.isBlank() ? "Новый документ" : limit(title.trim(), 300));
        doc.setContent(content);
        doc.setFieldsJson("{}");
        doc.setStatus(DocumentStatus.DRAFT);
        doc.setFavorite(false);
        doc.setManualEdited(true);
        return toDetail(repository.saveAndFlush(doc));
    }

    public Dtos.UserDocumentDetail get(User user, UUID id) {
        return toDetail(requireOwned(user, id));
    }

    @Transactional
    public Dtos.UserDocumentDetail update(User user, UUID id, Dtos.UpdateUserDocumentRequest request) {
        UserDocument doc = requireOwned(user, id);
        if (request.title() != null) {
            String title = request.title().trim();
            doc.setTitle(title.isEmpty() ? "Без названия" : limit(title, 300));
        }
        if (request.content() != null) {
            doc.setContent(request.content());
        }
        if (request.fields() != null) {
            doc.setFieldsJson(templateService.writeJson(request.fields()));
        }
        if (request.status() != null) {
            doc.setStatus(request.status());
        }
        if (request.favorite() != null) {
            doc.setFavorite(request.favorite());
        }
        if (request.manualEdited() != null) {
            doc.setManualEdited(request.manualEdited());
        }
        repository.saveAndFlush(doc);
        return toDetail(doc);
    }

    @Transactional
    public Dtos.UserDocumentDetail rebuild(User user, UUID id, Map<String, String> providedFields) {
        UserDocument doc = requireOwned(user, id);
        DocumentTemplate template = doc.getTemplate();
        if (template == null || template.getRawContent() == null) {
            throw ApiException.badRequest("Этот документ создан без шаблона — пересборка недоступна");
        }
        List<Dtos.FieldDef> defs = templateService.parseFields(template.getFieldsJson());
        Map<String, String> existing = templateService.parseFieldValues(doc.getFieldsJson());
        Map<String, String> provided = providedFields == null ? Map.of() : providedFields;
        Map<String, String> values = new LinkedHashMap<>();
        for (Dtos.FieldDef def : defs) {
            if (provided.containsKey(def.key())) {
                values.put(def.key(), provided.get(def.key()) == null ? "" : provided.get(def.key()));
            } else if (existing.containsKey(def.key())) {
                values.put(def.key(), existing.get(def.key()));
            } else {
                values.put(def.key(), templateService.defaultFor(def));
            }
        }
        String content = TemplateRenderer.render(template.getRawContent(), values, defs);
        doc.setFieldsJson(templateService.writeJson(values));
        doc.setContent(content);
        doc.setManualEdited(false);
        repository.saveAndFlush(doc);
        return toDetail(doc);
    }

    @Transactional
    public Dtos.UserDocumentDetail setFavorite(User user, UUID id, boolean favorite) {
        UserDocument doc = requireOwned(user, id);
        doc.setFavorite(favorite);
        repository.saveAndFlush(doc);
        return toDetail(doc);
    }

    @Transactional
    public void delete(User user, UUID id) {
        UserDocument doc = requireOwned(user, id);
        repository.delete(doc);
    }

    public UserDocument requireOwned(User user, UUID id) {
        return repository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> ApiException.notFound("Документ не найден"));
    }

    public Dtos.UserDocumentDetail toDetail(UserDocument d) {
        DocumentTemplate template = d.getTemplate();
        String raw = null;
        List<Dtos.FieldDef> templateFields = List.of();
        if (template != null) {
            raw = template.getRawContent();
            templateFields = templateService.parseFields(template.getFieldsJson());
        }
        Map<String, String> fields = templateService.parseFieldValues(d.getFieldsJson());
        return new Dtos.UserDocumentDetail(
                d.getId(), d.getTitle(), d.getContent(), d.getStatus(), d.isFavorite(), d.isManualEdited(),
                d.getTemplateSlug(), d.getTemplateTitle(),
                template == null ? null : template.getCategory(),
                d.getSourceDocumentId(), d.getSourceLabel(), fields, templateFields, raw,
                d.getContent() == null ? 0 : d.getContent().length(), d.getCreatedAt(), d.getUpdatedAt()
        );
    }

    private Dtos.UserDocumentSummary toSummary(UserDocument d) {
        String content = safe(d.getContent());
        String excerpt = content.replaceAll("\\s+", " ").trim();
        if (excerpt.length() > 180) {
            excerpt = excerpt.substring(0, 180).trim() + "…";
        }
        return new Dtos.UserDocumentSummary(
                d.getId(), d.getTitle(), d.getStatus(), d.isFavorite(), d.getTemplateSlug(), d.getTemplateTitle(),
                d.getSourceDocumentId(), d.getSourceLabel(), excerpt, content.length(), d.getCreatedAt(), d.getUpdatedAt()
        );
    }

    private String safe(String value) {
        return value == null ? "" : value;
    }

    private String limit(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }
}
