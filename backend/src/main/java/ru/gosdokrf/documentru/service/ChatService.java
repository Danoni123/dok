package ru.gosdokrf.documentru.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.gosdokrf.documentru.dto.Dtos;
import ru.gosdokrf.documentru.model.Chat;
import ru.gosdokrf.documentru.model.ChatMessage;
import ru.gosdokrf.documentru.model.ChatStatus;
import ru.gosdokrf.documentru.model.Role;
import ru.gosdokrf.documentru.model.User;
import ru.gosdokrf.documentru.repo.ChatMessageRepository;
import ru.gosdokrf.documentru.repo.ChatRepository;
import ru.gosdokrf.documentru.web.ApiException;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class ChatService {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm").withZone(ZoneId.of("Europe/Moscow"));

    private final ChatRepository chatRepository;
    private final ChatMessageRepository messageRepository;

    public ChatService(ChatRepository chatRepository, ChatMessageRepository messageRepository) {
        this.chatRepository = chatRepository;
        this.messageRepository = messageRepository;
    }

    public boolean isStaff(User user) {
        return user.getRole() == Role.ADMIN || user.getRole() == Role.LAWYER;
    }

    @Transactional(readOnly = true)
    public List<Dtos.ChatSummary> list(User user, String status, String q) {
        boolean staff = isStaff(user);
        List<Chat> chats = staff ? chatRepository.findAllByOrderByLastMessageAtDesc() : chatRepository.findByUserIdOrderByLastMessageAtDesc(user.getId());
        List<UUID> ids = chats.stream().map(Chat::getId).toList();
        Map<UUID, Long> unread = new HashMap<>();
        if (!ids.isEmpty()) {
            List<Object[]> rows = staff ? messageRepository.unreadByChatForStaff(ids) : messageRepository.unreadByChatForUser(ids);
            for (Object[] row : rows) {
                unread.put((UUID) row[0], ((Number) row[1]).longValue());
            }
        }
        String query = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        List<Dtos.ChatSummary> result = new ArrayList<>();
        for (Chat c : chats) {
            if (status != null && !status.isBlank() && !c.getStatus().name().equalsIgnoreCase(status)) {
                continue;
            }
            if (!query.isEmpty()) {
                String haystack = (c.getSubject() + " " + c.getUser().getFullName() + " " + c.getUser().getEmail()
                        + " " + (c.getLastMessage() == null ? "" : c.getLastMessage())).toLowerCase(Locale.ROOT);
                if (!haystack.contains(query)) {
                    continue;
                }
            }
            result.add(new Dtos.ChatSummary(
                    c.getId(), c.getSubject(), c.getStatus().name(),
                    c.getUser().getFullName(), c.getUser().getEmail(),
                    c.getUser().getId().equals(user.getId()),
                    c.getLastMessage(), c.getLastMessageAt(), c.getCreatedAt(),
                    unread.getOrDefault(c.getId(), 0L)
            ));
        }
        return result;
    }

    @Transactional
    public Dtos.ChatDetail create(User user, Dtos.CreateChatRequest request) {
        String firstMessage = request.message().trim();
        String subject = request.subject() == null || request.subject().isBlank()
                ? defaultSubject(firstMessage)
                : limit(request.subject().trim(), 250);
        Chat chat = new Chat();
        chat.setUser(user);
        chat.setSubject(subject);
        chat.setStatus(ChatStatus.OPEN);
        chat.setLastMessage(excerpt(firstMessage));
        chat.setLastMessageAt(Instant.now());
        chat = chatRepository.save(chat);

        ChatMessage message = new ChatMessage();
        message.setChat(chat);
        message.setSender(user);
        message.setSenderRole("USER");
        message.setSenderName(user.getFullName());
        message.setBody(firstMessage);
        messageRepository.save(message);
        return detail(user, chat.getId());
    }

    @Transactional
    public Dtos.ChatDetail detail(User user, UUID chatId) {
        Chat chat = requireAccess(user, chatId);
        Instant now = Instant.now();
        if (isStaff(user)) {
            messageRepository.markReadForStaff(chatId, now);
        } else {
            messageRepository.markReadForUser(chatId, now);
        }
        List<ChatMessage> messages = messageRepository.findByChatIdOrderByCreatedAtAsc(chatId);
        List<Dtos.ChatMessageDto> dtos = messages.stream().map(m -> new Dtos.ChatMessageDto(
                m.getId(), m.getSenderRole(), senderName(m), m.getBody(), m.getCreatedAt()
        )).toList();
        return new Dtos.ChatDetail(chat.getId(), chat.getSubject(), chat.getStatus().name(), chat.getUser().getId(),
                chat.getUser().getFullName(), chat.getUser().getEmail(), chat.getCreatedAt(), chat.getLastMessageAt(), dtos);
    }

    @Transactional
    public Dtos.ChatDetail send(User user, UUID chatId, String body) {
        Chat chat = requireAccess(user, chatId);
        String text = body == null ? "" : body.trim();
        if (text.isEmpty()) {
            throw ApiException.badRequest("Сообщение не может быть пустым");
        }
        if (text.length() > 6000) {
            throw ApiException.badRequest("Сообщение слишком длинное");
        }
        boolean staff = isStaff(user);
        ChatMessage message = new ChatMessage();
        message.setChat(chat);
        message.setSender(user);
        message.setSenderRole(staff ? "LAWYER" : "USER");
        message.setSenderName(user.getFullName());
        message.setBody(text);
        messageRepository.save(message);

        chat.setLastMessage(excerpt(text));
        chat.setLastMessageAt(Instant.now());
        if (!staff && chat.getStatus() == ChatStatus.CLOSED) {
            chat.setStatus(ChatStatus.OPEN);
        }
        chatRepository.save(chat);
        return detail(user, chatId);
    }

    @Transactional
    public Dtos.ChatDetail setStatus(User user, UUID chatId, String status) {
        if (!isStaff(user)) {
            throw ApiException.forbidden("Недостаточно прав");
        }
        Chat chat = chatRepository.findById(chatId).orElseThrow(() -> ApiException.notFound("Обращение не найдено"));
        ChatStatus newStatus;
        try {
            newStatus = ChatStatus.valueOf(status == null ? "" : status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("Некорректный статус обращения");
        }
        chat.setStatus(newStatus);
        chatRepository.save(chat);
        return detail(user, chatId);
    }

    @Transactional(readOnly = true)
    public long unreadCount(User user) {
        if (isStaff(user)) {
            return messageRepository.countAllUnreadForStaff();
        }
        return messageRepository.countAllUnreadForUser(user.getId());
    }

    public Map<String, Long> staffCounters() {
        Map<String, Long> map = new LinkedHashMap<>();
        long total = chatRepository.count();
        long open = chatRepository.findAll().stream().filter(c -> c.getStatus() == ChatStatus.OPEN).count();
        map.put("total", total);
        map.put("open", open);
        return map;
    }

    private Chat requireAccess(User user, UUID chatId) {
        Chat chat = chatRepository.findById(chatId).orElseThrow(() -> ApiException.notFound("Обращение не найдено"));
        if (!isStaff(user) && !chat.getUser().getId().equals(user.getId())) {
            throw ApiException.notFound("Обращение не найдено");
        }
        return chat;
    }

    private String senderName(ChatMessage m) {
        if (m.getSenderName() != null && !m.getSenderName().isBlank()) {
            return m.getSenderName();
        }
        if (m.getSender() != null) {
            return m.getSender().getFullName();
        }
        return "Сотрудник сервиса";
    }

    private String defaultSubject(String message) {
        String oneLine = message.replaceAll("\\s+", " ").trim();
        String date = DATE_FMT.format(Instant.now());
        if (oneLine.length() <= 70) {
            return limit(oneLine, 250);
        }
        return limit(oneLine.substring(0, 70).trim() + "…", 250) + " · " + date;
    }

    private String excerpt(String text) {
        String oneLine = text.replaceAll("\\s+", " ").trim();
        return oneLine.length() > 240 ? oneLine.substring(0, 240).trim() + "…" : oneLine;
    }

    private String limit(String value, int max) {
        if (value == null) {
            return "";
        }
        return value.length() <= max ? value : value.substring(0, max);
    }
}
