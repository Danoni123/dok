package ru.gosdokrf.documentru.repo;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.gosdokrf.documentru.model.SyncLog;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SyncLogRepository extends JpaRepository<SyncLog, UUID> {
    List<SyncLog> findTop25ByOrderByStartedAtDesc();

    Optional<SyncLog> findFirstByOrderByStartedAtDesc();

    Optional<SyncLog> findFirstBySourceCodeOrderByStartedAtDesc(String sourceCode);
}
