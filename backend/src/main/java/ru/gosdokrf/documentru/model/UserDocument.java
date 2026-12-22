package ru.gosdokrf.documentru.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "user_documents", indexes = {
        @Index(name = "idx_user_docs_user", columnList = "user_id"),
        @Index(name = "idx_user_docs_updated", columnList = "updated_at")
})
@Getter
@Setter
@NoArgsConstructor
public class UserDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "template_id")
    private DocumentTemplate template;

    /** Слаг шаблона на момент создания (на случай изменения шаблона) */
    @Column(name = "template_slug", length = 120)
    private String templateSlug;

    @Column(name = "template_title", length = 250)
    private String templateTitle;

    @Column(name = "source_document_id")
    private UUID sourceDocumentId;

    @Column(name = "source_label", length = 300)
    private String sourceLabel;

    @Column(nullable = false, length = 300)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String content = "";

    @Column(name = "fields_json", columnDefinition = "TEXT")
    private String fieldsJson = "{}";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DocumentStatus status = DocumentStatus.DRAFT;

    @Column(nullable = false)
    private boolean favorite = false;

    @Column(name = "manual_edited", nullable = false)
    private boolean manualEdited = false;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
