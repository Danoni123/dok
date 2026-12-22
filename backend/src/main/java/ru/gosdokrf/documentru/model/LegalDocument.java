package ru.gosdokrf.documentru.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "legal_documents",
        uniqueConstraints = @UniqueConstraint(name = "uk_legal_doc_source_external", columnNames = {"source_id", "external_id"}),
        indexes = {
                @Index(name = "idx_legal_docs_type", columnList = "doc_type"),
                @Index(name = "idx_legal_docs_block", columnList = "block"),
                @Index(name = "idx_legal_docs_date", columnList = "document_date"),
                @Index(name = "idx_legal_docs_authority", columnList = "authority")
        })
@Getter
@Setter
@NoArgsConstructor
public class LegalDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "source_id", nullable = false)
    private Source source;

    @Column(name = "external_id", nullable = false, length = 80)
    private String externalId;

    @Column(name = "eo_number", length = 60)
    private String eoNumber;

    @Column(name = "doc_type", length = 180)
    private String docType;

    @Column(columnDefinition = "TEXT")
    private String title;

    @Column(columnDefinition = "TEXT")
    private String summary;

    @Column(length = 500)
    private String authority;

    @Column(length = 120)
    private String number;

    @Column(length = 40)
    private String block;

    @Column(name = "document_date")
    private LocalDate documentDate;

    @Column(name = "publish_date")
    private LocalDate publishDate;

    @Column(name = "jd_reg_number", length = 80)
    private String jdRegNumber;

    @Column(name = "jd_reg_date")
    private LocalDate jdRegDate;

    @Column(name = "pages_count")
    private Integer pagesCount;

    @Column(name = "pdf_size")
    private Long pdfSize;

    @Column(name = "official_pdf_url", length = 600)
    private String officialPdfUrl;

    @Column(name = "source_url", length = 600)
    private String sourceUrl;

    /** Нормализованные тематики в виде ",тема1,тема2," */
    @Column(columnDefinition = "TEXT")
    private String topics;

    @Column(name = "full_text", columnDefinition = "TEXT")
    private String fullText;

    @Column(name = "full_text_loaded_at")
    private Instant fullTextLoadedAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
