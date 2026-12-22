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
import ru.gosdokrf.documentru.service.AuthService;
import ru.gosdokrf.documentru.service.ExportService;
import ru.gosdokrf.documentru.service.UserDocumentService;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/user-documents")
public class UserDocumentController {

    private final UserDocumentService userDocumentService;
    private final AuthService authService;
    private final ExportService exportService;

    public UserDocumentController(UserDocumentService userDocumentService, AuthService authService, ExportService exportService) {
        this.userDocumentService = userDocumentService;
        this.authService = authService;
        this.exportService = exportService;
    }

    @GetMapping
    public List<Dtos.UserDocumentSummary> list(@RequestParam(required = false) String status,
                                               @RequestParam(required = false) Boolean favorite,
                                               @RequestParam(required = false) String q) {
        return userDocumentService.list(authService.currentUser(), status, favorite, q);
    }

    @GetMapping("/summary")
    public Dtos.UserDocumentsSummary summary() {
        return userDocumentService.summary(authService.currentUser());
    }

    @PostMapping
    public ResponseEntity<Dtos.UserDocumentDetail> create(@RequestBody(required = false) Dtos.CreateUserDocumentRequest request) {
        User user = authService.currentUser();
        return ResponseEntity.status(HttpStatus.CREATED).body(userDocumentService.create(user, request));
    }

    @GetMapping("/{id}")
    public Dtos.UserDocumentDetail get(@PathVariable UUID id) {
        return userDocumentService.get(authService.currentUser(), id);
    }

    @PutMapping("/{id}")
    public Dtos.UserDocumentDetail update(@PathVariable UUID id, @RequestBody Dtos.UpdateUserDocumentRequest request) {
        return userDocumentService.update(authService.currentUser(), id, request);
    }

    @PostMapping("/{id}/render")
    public Dtos.UserDocumentDetail rebuild(@PathVariable UUID id, @RequestBody(required = false) Dtos.RenderRequest request) {
        return userDocumentService.rebuild(authService.currentUser(), id, request == null ? null : request.fields());
    }

    @PatchMapping("/{id}/favorite")
    public Dtos.UserDocumentDetail favorite(@PathVariable UUID id, @RequestBody Dtos.FavoriteRequest request) {
        return userDocumentService.setFavorite(authService.currentUser(), id, request.favorite());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        userDocumentService.delete(authService.currentUser(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/export/pdf")
    public ResponseEntity<byte[]> exportPdf(@PathVariable UUID id) {
        User user = authService.currentUser();
        Dtos.UserDocumentDetail doc = userDocumentService.get(user, id);
        byte[] bytes = exportService.toPdf(doc.title(), doc.content());
        String name = ExportService.safeFileName(doc.title(), "pdf");
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name, StandardCharsets.UTF_8).build().toString())
                .cacheControl(CacheControl.noStore())
                .body(bytes);
    }

    @GetMapping("/{id}/export/docx")
    public ResponseEntity<byte[]> exportDocx(@PathVariable UUID id) {
        User user = authService.currentUser();
        Dtos.UserDocumentDetail doc = userDocumentService.get(user, id);
        byte[] bytes = exportService.toDocx(doc.title(), doc.content());
        String name = ExportService.safeFileName(doc.title(), "docx");
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.wordprocessingml.document"))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name, StandardCharsets.UTF_8).build().toString())
                .cacheControl(CacheControl.noStore())
                .body(bytes);
    }
}
