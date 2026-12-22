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
@Table(name = "document_templates",
        indexes = @Index(name = "idx_templates_category", columnList = "category"))
@Getter
@Setter
@NoArgsConstructor
public class DocumentTemplate {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, length = 120)
    private String slug;

    @Column(nullable = false, length = 250)
    private String title;

    @Column(nullable = false, length = 120)
    private String category;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "legal_basis", columnDefinition = "TEXT")
    private String legalBasis;

    @Column(name = "source_name", length = 250)
    private String sourceName;

    @Column(name = "source_url", length = 600)
    private String sourceUrl;

    @Column(length = 160)
    private String license;

    /** JSON-массив описаний полей шаблона */
    @Column(name = "fields_json", columnDefinition = "TEXT")
    private String fieldsJson;

    @Column(name = "raw_content", columnDefinition = "TEXT")
    private String rawContent;

    @Column(columnDefinition = "TEXT")
    private String instructions;

    @Column(name = "use_count", nullable = false)
    private long useCount = 0;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "remote_synced_at")
    private Instant remoteSyncedAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
