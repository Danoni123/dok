package ru.gosdokrf.documentru.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.env.ConfigurableEnvironment;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;

/**
 * Поддержка единой строки подключения к PostgreSQL (Render «Internal Database URL»,
 * Heroku, Railway и т. п.) в переменной DATABASE_URL (или SPRING_DATASOURCE_URL).
 *
 * Render и другие хостинги часто выдают одну строку вида
 *   postgresql://user:password@host:5432/dbname?sslmode=require
 * JDBC такой формат не понимает, поэтому здесь она преобразуется в
 *   jdbc:postgresql://host:5432/dbname?sslmode=require
 * вместе с логином и паролем.
 *
 * Если задан DB_HOST (или готовый jdbc-URL), переменная DATABASE_URL игнорируется —
 * приоритет у явных DB_HOST / DB_PORT / POSTGRES_* из application.yml.
 */
public class DatabaseUrlEnvironmentPostProcessor implements EnvironmentPostProcessor {

    private static final String RENDER_EXTERNAL_SUFFIX = ".render.com";

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        // Важно: читаем только переменные окружения (системные свойства),
        // а не значения по умолчанию из application.yml (там всегда есть localhost).
        String explicitHost = environment.getProperty("DB_HOST");
        String explicitJdbc = environment.getProperty("SPRING_DATASOURCE_URL");
        if (explicitHost != null && !explicitHost.isBlank()) {
            return;
        }
        if (explicitJdbc != null && explicitJdbc.startsWith("jdbc:")) {
            return;
        }

        String raw = firstNonBlank(
                environment.getProperty("DATABASE_URL"),
                explicitJdbc);
        if (raw == null) {
            return;
        }

        String trimmed = raw.trim();
        if (!trimmed.startsWith("postgres://") && !trimmed.startsWith("postgresql://")) {
            return;
        }

        try {
            URI uri = URI.create(trimmed);
            String host = uri.getHost();
            if (host == null || host.isBlank()) {
                return;
            }
            int port = uri.getPort() > 0 ? uri.getPort() : 5432;
            String database = uri.getPath() == null ? "" : uri.getPath();
            if (database.startsWith("/")) {
                database = database.substring(1);
            }
            if (database.isBlank()) {
                database = "postgres";
            }

            String query = uri.getRawQuery();
            if (query == null || query.isBlank()) {
                query = "";
            }
            if (!query.contains("sslmode=") && host.endsWith(RENDER_EXTERNAL_SUFFIX)) {
                query = query.isEmpty() ? "sslmode=require" : query + "&sslmode=require";
            }
            String url = "jdbc:postgresql://" + host + ":" + port + "/" + database
                    + (query.isEmpty() ? "" : "?" + query);

            System.setProperty("spring.datasource.url", url);
            if (uri.getRawUserInfo() != null) {
                String[] parts = uri.getRawUserInfo().split(":", 2);
                System.setProperty("spring.datasource.username", decode(parts[0]));
                if (parts.length > 1) {
                    System.setProperty("spring.datasource.password", decode(parts[1]));
                }
            }
            System.out.println("[Документ.ru] Подключение к БД взято из DATABASE_URL: " + host + ":" + port + "/" + database);
        } catch (IllegalArgumentException e) {
            System.err.println("[Документ.ru] Не удалось разобрать DATABASE_URL: " + e.getMessage());
        }
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                return v;
            }
        }
        return null;
    }

    private static String decode(String value) {
        return URLDecoder.decode(value, StandardCharsets.UTF_8);
    }
}
