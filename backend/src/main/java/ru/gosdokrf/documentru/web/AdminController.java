package ru.gosdokrf.documentru.web;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.gosdokrf.documentru.dto.Dtos;
import ru.gosdokrf.documentru.service.IngestionService;
import ru.gosdokrf.documentru.service.StatsService;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final StatsService statsService;
    private final IngestionService ingestionService;

    public AdminController(StatsService statsService, IngestionService ingestionService) {
        this.statsService = statsService;
        this.ingestionService = ingestionService;
    }

    @GetMapping("/overview")
    public Dtos.AdminOverview overview() {
        return statsService.overview();
    }

    @GetMapping("/logs")
    public List<Dtos.SyncLogDto> logs() {
        return statsService.syncLogs();
    }

    @GetMapping("/sources")
    public List<Dtos.SourceDto> sources() {
        return statsService.sources();
    }

    @PostMapping("/sync")
    public Map<String, Object> sync() {
        Map<String, Object> result = new LinkedHashMap<>();
        if (ingestionService.isRunning()) {
            result.put("started", false);
            result.put("message", "Синхронизация уже выполняется. Дождитесь её завершения.");
            return result;
        }
        ingestionService.syncAllAsync("manual");
        result.put("started", true);
        result.put("message", "Синхронизация запущена. Данные обновятся в течение 1–2 минут.");
        return result;
    }
}
