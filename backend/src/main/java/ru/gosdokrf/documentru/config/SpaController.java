package ru.gosdokrf.documentru.config;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Корневой адрес отдаёт собранное SPA (index.html раздаётся обработчиком статики из WebConfig).
 * Остальные клиентские маршруты (/catalog, /templates/... и т.д.) обслуживает SPA-fallback в WebConfig.
 */
@Controller
public class SpaController {

    @GetMapping("/")
    public String root() {
        return "forward:/index.html";
    }
}
