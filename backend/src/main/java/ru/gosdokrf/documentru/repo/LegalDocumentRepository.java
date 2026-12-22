package ru.gosdokrf.documentru.repo;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.gosdokrf.documentru.model.LegalDocument;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface LegalDocumentRepository extends JpaRepository<LegalDocument, UUID> {
    Optional<LegalDocument> findBySourceIdAndExternalId(UUID sourceId, String externalId);

    long countBySourceId(UUID sourceId);

    @Query("select count(d) from LegalDocument d where d.createdAt >= :from")
    long countCreatedSince(@Param("from") Instant from);
}
