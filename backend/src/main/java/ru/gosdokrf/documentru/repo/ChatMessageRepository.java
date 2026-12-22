package ru.gosdokrf.documentru.repo;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.gosdokrf.documentru.model.ChatMessage;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, UUID> {
    List<ChatMessage> findByChatIdOrderByCreatedAtAsc(UUID chatId);

    @Query("select count(m) from ChatMessage m where m.chat.id = :chatId and m.senderRole <> 'USER' and m.readAt is null")
    long countUnreadForUser(@Param("chatId") UUID chatId);

    @Query("select count(m) from ChatMessage m where m.chat.id = :chatId and m.senderRole = 'USER' and m.readAt is null")
    long countUnreadForStaff(@Param("chatId") UUID chatId);

    @Query("select count(m) from ChatMessage m where m.chat.user.id = :userId and m.senderRole <> 'USER' and m.readAt is null")
    long countAllUnreadForUser(@Param("userId") UUID userId);

    @Query("select count(m) from ChatMessage m where m.senderRole = 'USER' and m.readAt is null")
    long countAllUnreadForStaff();

    @Modifying
    @Query("update ChatMessage m set m.readAt = :now where m.chat.id = :chatId and m.senderRole <> 'USER' and m.readAt is null")
    int markReadForUser(@Param("chatId") UUID chatId, @Param("now") Instant now);

    @Modifying
    @Query("update ChatMessage m set m.readAt = :now where m.chat.id = :chatId and m.senderRole = 'USER' and m.readAt is null")
    int markReadForStaff(@Param("chatId") UUID chatId, @Param("now") Instant now);

    @Query("select m.chat.id, count(m) from ChatMessage m where m.chat.id in :chatIds and m.senderRole <> 'USER' and m.readAt is null group by m.chat.id")
    List<Object[]> unreadByChatForUser(@Param("chatIds") List<UUID> chatIds);

    @Query("select m.chat.id, count(m) from ChatMessage m where m.chat.id in :chatIds and m.senderRole = 'USER' and m.readAt is null group by m.chat.id")
    List<Object[]> unreadByChatForStaff(@Param("chatIds") List<UUID> chatIds);
}
