package ru.gosdokrf.documentru.web;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import ru.gosdokrf.documentru.dto.Dtos;
import ru.gosdokrf.documentru.model.User;
import ru.gosdokrf.documentru.model.UserDocument;
import ru.gosdokrf.documentru.service.AuthService;
import ru.gosdokrf.documentru.service.DocumentService;
import ru.gosdokrf.documentru.service.UserDocumentService;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

@RestController
@RequestMapping("/api/documents")
public class DocumentController {

    private final DocumentService documentService;
    private final AuthService authService;
    private final UserDocumentService userDocumentService;

    public DocumentController(DocumentService documentService, AuthService authService, UserDocumentService userDocumentService) {
        this.documentService = documentService;
        this.authService = authService;
        this.userDocumentService = userDocumentService;
    }

    @GetMapping
    public Dtos.DocumentSearchResponse search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String block,
            @RequestParam(required = false) String topic,
            @RequestParam(required = false) String authority,
            @RequestParam(required = false) String dateFrom,
            @RequestParam(required = false) String dateTo,
            @RequestParam(required = false, defaultValue = "newest") String sort,
            @RequestParam(required = false, defaultValue = "0") int page,
            @RequestParam(required = false, defaultValue = "10") int size,
            @RequestParam(required = false, defaultValue = "false") boolean live
    ) {
        String cleanQ = q == null ? null : q.trim();
        if (cleanQ != null && cleanQ.length() > 200) {
            cleanQ = cleanQ.substring(0, 200);
        }
        String cleanSort = (sort == null || sort.isBlank()) ? "newest" : sort.trim().toLowerCase();
        if (!cleanSort.equals("newest") && !cleanSort.equals("oldest") && !cleanSort.equals("title")) {
            cleanSort = "newest";
        }
        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));
        DocumentService.SearchQuery query = new DocumentService.SearchQuery(
                cleanQ == null || cleanQ.isEmpty() ? null : cleanQ,
                blankToNull(type), blankToNull(block), blankToNull(topic), blankToNull(authority),
                DocumentService.parseDateParam(dateFrom), DocumentService.parseDateParam(dateTo),
                cleanSort, safePage, safeSize, live
        );
        return documentService.search(query);
    }

    @GetMapping("/{id}")
    public Dtos.DocumentDetail detail(@PathVariable UUID id) {
        return documentService.detail(id);
    }

    @GetMapping("/{id}/pdf")
    public ResponseEntity<byte[]> pdf(@PathVariable UUID id) {
        Dtos.DocumentDetail detail = documentService.detail(id);
        byte[] bytes = documentService.officialPdf(id);
        String name = "document-" + (detail.eoNumber() == null || detail.eoNumber().isBlank() ? id : detail.eoNumber()) + ".pdf";
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(name, StandardCharsets.UTF_8).build().toString())
                .cacheControl(CacheControl.noStore())
                .body(bytes);
    }

    @GetMapping("/{id}/text")
    public Dtos.DocumentTextResponse text(@PathVariable UUID id) {
        return documentService.fullText(id);
    }

    @PostMapping("/{id}/copy")
    public ResponseEntity<Dtos.UserDocumentDetail> copy(@PathVariable UUID id) {
        User user = authService.currentUser();
        UserDocument saved = documentService.copyForEditing(id, user);
        return ResponseEntity.status(HttpStatus.CREATED).body(userDocumentService.toDetail(saved));
    }

    private String blankToNull(String v) {
        if (v == null) {
            return null;
        }
        String t = v.trim();
        return t.isEmpty() ? null : t;
    }
}
