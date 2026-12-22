package ru.gosdokrf.documentru.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import ru.gosdokrf.documentru.model.DocumentStatus;
import ru.gosdokrf.documentru.model.SyncStatus;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class Dtos {

    private Dtos() {
    }

    // ---------- Auth ----------

    public record RegisterRequest(
            @NotBlank(message = "Укажите имя и фамилию")
            @Size(min = 2, max = 120, message = "Имя должно содержать от 2 до 120 символов")
            String fullName,
            @NotBlank(message = "Укажите email")
            @Email(message = "Некорректный email")
            @Size(max = 255, message = "Email слишком длинный")
            String email,
            @NotBlank(message = "Придумайте пароль")
            @Size(min = 8, max = 100, message = "Пароль должен содержать минимум 8 символов")
            String password,
            @AssertTrue(message = "Необходимо согласие на обработку персональных данных")
            boolean consent
    ) {
    }

    public record LoginRequest(
            @NotBlank(message = "Укажите email") @Email(message = "Некорректный email") String email,
            @NotBlank(message = "Укажите пароль") String password
    ) {
    }

    public record UpdateProfileRequest(
            @NotBlank(message = "Укажите имя") @Size(min = 2, max = 120, message = "Имя должно содержать от 2 до 120 символов") String fullName
    ) {
    }

    public record ChangePasswordRequest(
            @NotBlank(message = "Укажите текущий пароль") String currentPassword,
            @NotBlank(message = "Укажите новый пароль")
            @Size(min = 8, max = 100, message = "Новый пароль должен содержать минимум 8 символов")
            String newPassword
    ) {
    }

    public record UserDto(UUID id, String email, String fullName, String role, Instant createdAt) {
    }

    // ---------- Documents ----------

    public record DocumentCard(
            UUID id,
            String eoNumber,
            String docType,
            String title,
            String summary,
            String authority,
            String number,
            LocalDate documentDate,
            LocalDate publishDate,
            String block,
            List<String> topics,
            Integer pagesCount,
            String sourceCode,
            String sourceName,
            boolean hasFullText
    ) {
    }

    public record DocumentDetail(
            UUID id,
            String eoNumber,
            String docType,
            String title,
            String summary,
            String authority,
            String number,
            LocalDate documentDate,
            LocalDate publishDate,
            String block,
            List<String> topics,
            Integer pagesCount,
            Long pdfSize,
            String jdRegNumber,
            LocalDate jdRegDate,
            String sourceCode,
            String sourceName,
            String sourceUrl,
            String officialPdfUrl,
            String pdfProxyUrl,
            boolean hasFullText,
            Instant fullTextLoadedAt,
            Instant createdAt
    ) {
    }

    public record FacetItem(String value, String label, long count) {
    }

    public record Facets(
            List<FacetItem> types,
            List<FacetItem> blocks,
            List<FacetItem> topics,
            List<FacetItem> authorities
    ) {
    }

    public record DocumentSearchResponse(
            List<DocumentCard> content,
            int page,
            int size,
            long totalElements,
            int totalPages,
            Facets facets,
            boolean liveSearchUsed,
            String liveSearchMessage
    ) {
    }

    public record DocumentTextResponse(UUID id, String text, int characters, boolean extracted, String message) {
    }

    // ---------- Templates ----------

    public record FieldDef(
            String key,
            String label,
            String type,
            String placeholder,
            boolean required,
            List<String> options,
            String hint,
            String defaultValue
    ) {
    }

    public record TemplateCard(
            UUID id,
            String slug,
            String title,
            String category,
            String description,
            String legalBasis,
            String sourceName,
            String sourceUrl,
            String license,
            long useCount,
            int fieldCount,
            boolean remoteSynced,
            Instant updatedAt
    ) {
    }

    public record TemplateDetail(
            UUID id,
            String slug,
            String title,
            String category,
            String description,
            String legalBasis,
            String sourceName,
            String sourceUrl,
            String license,
            long useCount,
            boolean remoteSynced,
            Instant updatedAt,
            List<FieldDef> fields,
            String rawContent,
            String previewContent,
            String instructions
    ) {
    }

    public record TemplateCategoriesResponse(List<FacetItem> categories) {
    }

    public record RenderRequest(Map<String, String> fields) {
    }

    public record RenderResponse(String content, List<String> missingFields, int filledFields, int totalFields) {
    }

    // ---------- User documents ----------

    public record UserDocumentSummary(
            UUID id,
            String title,
            DocumentStatus status,
            boolean favorite,
            String templateSlug,
            String templateTitle,
            UUID sourceDocumentId,
            String sourceLabel,
            String excerpt,
            int characters,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record UserDocumentDetail(
            UUID id,
            String title,
            String content,
            DocumentStatus status,
            boolean favorite,
            boolean manualEdited,
            String templateSlug,
            String templateTitle,
            String templateCategory,
            UUID sourceDocumentId,
            String sourceLabel,
            Map<String, String> fields,
            List<FieldDef> templateFields,
            String templateRawContent,
            int characters,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record CreateUserDocumentRequest(
            String title,
            String content
    ) {
    }

    public record UpdateUserDocumentRequest(
            String title,
            String content,
            Map<String, String> fields,
            DocumentStatus status,
            Boolean favorite,
            Boolean manualEdited
    ) {
    }

    public record FavoriteRequest(boolean favorite) {
    }

    public record UserDocumentsSummary(long total, long drafts, long ready, long favorites) {
    }

    // ---------- Chats ----------

    public record ChatMessageDto(
            UUID id,
            String senderRole,
            String senderName,
            String body,
            Instant createdAt
    ) {
    }

    public record ChatSummary(
            UUID id,
            String subject,
            String status,
            String userName,
            String userEmail,
            boolean own,
            String lastMessage,
            Instant lastMessageAt,
            Instant createdAt,
            long unread
    ) {
    }

    public record ChatDetail(
            UUID id,
            String subject,
            String status,
            UUID userId,
            String userName,
            String userEmail,
            Instant createdAt,
            Instant lastMessageAt,
            List<ChatMessageDto> messages
    ) {
    }

    public record CreateChatRequest(
            @Size(max = 250, message = "Тема слишком длинная") String subject,
            @NotBlank(message = "Опишите ваш вопрос") @Size(max = 6000, message = "Сообщение слишком длинное") String message
    ) {
    }

    public record SendMessageRequest(
            @NotBlank(message = "Сообщение не может быть пустым")
            @Size(max = 6000, message = "Сообщение слишком длинное")
            String body
    ) {
    }

    public record UnreadCountResponse(long unread) {
    }

    // ---------- Sources / stats / admin ----------

    public record SourceDto(
            UUID id,
            String code,
            String name,
            String description,
            String url,
            String type,
            String license,
            Instant lastSyncedAt,
            String lastStatus,
            String lastMessage,
            long documentCount
    ) {
    }

    public record SyncLogDto(
            UUID id,
            String sourceCode,
            String triggerType,
            Instant startedAt,
            Instant finishedAt,
            SyncStatus status,
            int insertedCount,
            int updatedCount,
            String message,
            long durationMs
    ) {
    }

    public record PublicStats(
            long documents,
            long templates,
            long sources,
            long documentsToday,
            long documentsThisMonth,
            long templatesUsed,
            Instant lastSyncAt,
            String lastSyncStatus
    ) {
    }

    public record AdminOverview(
            PublicStats stats,
            long users,
            long chatsOpen,
            long chatsTotal,
            long unreadMessages,
            boolean syncRunning,
            List<SyncLogDto> syncLogs,
            List<SourceDto> sources
    ) {
    }
}
