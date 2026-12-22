package ru.gosdokrf.documentru.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * Раздаёт собранный frontend из frontend/dist и поддерживает клиентскую маршрутизацию SPA:
 * любой путь, не относящийся к API и не совпадающий со статическим файлом, отдаёт index.html.
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    private static final Logger log = LoggerFactory.getLogger(WebConfig.class);

    @Value("${app.frontend-dir:../frontend/dist}")
    private String frontendDir;

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        Path dist = Paths.get(frontendDir).toAbsolutePath().normalize();
        if (!Files.isDirectory(dist) || !Files.isRegularFile(dist.resolve("index.html"))) {
            log.info("Сборка frontend не найдена в {} — статика будет раздаваться только в dev-режиме Vite (порт 5173)", dist);
            return;
        }
        String location = dist.toUri().toString();
        FileSystemResource index = new FileSystemResource(dist.resolve("index.html"));
        registry.addResourceHandler("/**")
                .addResourceLocations(location)
                .setCachePeriod(0)
                .resourceChain(true)
                .addResolver(new PathResourceResolver() {
                    @Override
                    protected Resource getResource(String resourcePath, Resource location) throws IOException {
                        if (resourcePath.equals("api") || resourcePath.startsWith("api/")) {
                            return null;
                        }
                        String path = resourcePath.startsWith("/") ? resourcePath.substring(1) : resourcePath;
                        if (path.isEmpty()) {
                            return index;
                        }
                        Resource requested = location.createRelative(path);
                        if (requested.exists() && requested.isFile() && requested.isReadable() && isInside(dist, requested)) {
                            return requested;
                        }
                        if (resourcePath.contains(".")) {
                            // отсутствующий статический файл (js, css, изображение) не подменяем на index.html
                            return null;
                        }
                        return index;
                    }
                });
        log.info("Frontend будет раздаваться из {}", dist);
    }

    private boolean isInside(Path root, Resource resource) {
        try {
            Path p = resource.getFile().toPath().toAbsolutePath().normalize();
            return p.startsWith(root);
        } catch (IOException ex) {
            return false;
        }
    }
}
