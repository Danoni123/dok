package ru.gosdokrf.documentru.web;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.gosdokrf.documentru.dto.Dtos;
import ru.gosdokrf.documentru.service.StatsService;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class PublicController {

    private final StatsService statsService;

    public PublicController(StatsService statsService) {
        this.statsService = statsService;
    }

    @GetMapping("/sources")
    public List<Dtos.SourceDto> sources() {
        return statsService.sources();
    }

    @GetMapping("/stats")
    public Dtos.PublicStats stats() {
        return statsService.publicStats();
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("status", "ok");
        map.put("time", Instant.now());
        map.put("service", "documentru");
        return map;
    }
}
