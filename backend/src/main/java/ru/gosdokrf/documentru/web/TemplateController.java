package ru.gosdokrf.documentru.web;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import ru.gosdokrf.documentru.dto.Dtos;
import ru.gosdokrf.documentru.model.User;
import ru.gosdokrf.documentru.model.UserDocument;
import ru.gosdokrf.documentru.service.AuthService;
import ru.gosdokrf.documentru.service.TemplateService;
import ru.gosdokrf.documentru.service.UserDocumentService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/templates")
public class TemplateController {

    private final TemplateService templateService;
    private final AuthService authService;
    private final UserDocumentService userDocumentService;

    public TemplateController(TemplateService templateService, AuthService authService, UserDocumentService userDocumentService) {
        this.templateService = templateService;
        this.authService = authService;
        this.userDocumentService = userDocumentService;
    }

    @GetMapping
    public List<Dtos.TemplateCard> list(@RequestParam(required = false) String category,
                                        @RequestParam(required = false) String q) {
        return templateService.list(blankToNull(category), q);
    }

    @GetMapping("/categories")
    public Dtos.TemplateCategoriesResponse categories() {
        return new Dtos.TemplateCategoriesResponse(templateService.categories());
    }

    @GetMapping("/{slug}")
    public Dtos.TemplateDetail detail(@PathVariable String slug) {
        return templateService.detail(slug);
    }

    @PostMapping("/{slug}/render")
    public Dtos.RenderResponse render(@PathVariable String slug, @RequestBody(required = false) Dtos.RenderRequest request) {
        return templateService.render(slug, request == null ? Map.of() : request.fields());
    }

    @PostMapping("/{slug}/use")
    public ResponseEntity<Dtos.UserDocumentDetail> use(@PathVariable String slug) {
        User user = authService.currentUser();
        UserDocument doc = templateService.useTemplate(slug, user);
        return ResponseEntity.status(HttpStatus.CREATED).body(userDocumentService.toDetail(doc));
    }

    private String blankToNull(String v) {
        if (v == null) {
            return null;
        }
        String t = v.trim();
        return t.isEmpty() ? null : t;
    }
}
