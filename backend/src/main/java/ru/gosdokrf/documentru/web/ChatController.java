package ru.gosdokrf.documentru.web;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import ru.gosdokrf.documentru.dto.Dtos;
import ru.gosdokrf.documentru.model.User;
import ru.gosdokrf.documentru.service.AuthService;
import ru.gosdokrf.documentru.service.ChatService;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/chats")
public class ChatController {

    private final ChatService chatService;
    private final AuthService authService;

    public ChatController(ChatService chatService, AuthService authService) {
        this.chatService = chatService;
        this.authService = authService;
    }

    @GetMapping
    public List<Dtos.ChatSummary> list(@RequestParam(required = false) String status,
                                       @RequestParam(required = false) String q) {
        return chatService.list(authService.currentUser(), status, q);
    }

    @PostMapping
    public ResponseEntity<Dtos.ChatDetail> create(@Valid @RequestBody Dtos.CreateChatRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(chatService.create(authService.currentUser(), request));
    }

    @GetMapping("/unread-count")
    public Dtos.UnreadCountResponse unreadCount() {
        return new Dtos.UnreadCountResponse(chatService.unreadCount(authService.currentUser()));
    }

    @GetMapping("/{id}")
    public Dtos.ChatDetail detail(@PathVariable UUID id) {
        return chatService.detail(authService.currentUser(), id);
    }

    @PostMapping("/{id}/messages")
    public Dtos.ChatDetail send(@PathVariable UUID id, @Valid @RequestBody Dtos.SendMessageRequest request) {
        return chatService.send(authService.currentUser(), id, request.body());
    }

    @PatchMapping("/{id}/status")
    public Dtos.ChatDetail status(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        User user = authService.currentUser();
        return chatService.setStatus(user, id, body == null ? null : body.get("status"));
    }
}
