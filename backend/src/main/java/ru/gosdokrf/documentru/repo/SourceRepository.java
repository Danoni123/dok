package ru.gosdokrf.documentru.repo;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.gosdokrf.documentru.model.Source;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SourceRepository extends JpaRepository<Source, UUID> {
    Optional<Source> findByCode(String code);

    List<Source> findAllByOrderByCreatedAtAsc();
}
