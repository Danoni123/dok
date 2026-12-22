package ru.gosdokrf.documentru.repo;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.gosdokrf.documentru.model.Chat;

import java.util.List;
import java.util.UUID;

public interface ChatRepository extends JpaRepository<Chat, UUID> {
    List<Chat> findByUserIdOrderByLastMessageAtDesc(UUID userId);

    List<Chat> findAllByOrderByLastMessageAtDesc();
}
