package ru.gosdokrf.documentru.repo;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import ru.gosdokrf.documentru.model.DocumentTemplate;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DocumentTemplateRepository extends JpaRepository<DocumentTemplate, UUID> {
    Optional<DocumentTemplate> findBySlug(String slug);

    List<DocumentTemplate> findAllByActiveTrueOrderByUseCountDescTitleAsc();

    long countByActiveTrue();

    @Query("select coalesce(sum(t.useCount), 0) from DocumentTemplate t")
    long sumUseCount();
}
