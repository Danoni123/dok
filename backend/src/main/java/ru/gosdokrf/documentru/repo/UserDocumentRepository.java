package ru.gosdokrf.documentru.repo;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.gosdokrf.documentru.model.DocumentStatus;
import ru.gosdokrf.documentru.model.UserDocument;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserDocumentRepository extends JpaRepository<UserDocument, UUID> {
    List<UserDocument> findByUserIdOrderByUpdatedAtDesc(UUID userId);

    Optional<UserDocument> findByIdAndUserId(UUID id, UUID userId);

    long countByUserId(UUID userId);

    long countByUserIdAndStatus(UUID userId, DocumentStatus status);

    long countByUserIdAndFavoriteTrue(UUID userId);

    long countByTemplateId(UUID templateId);
}
