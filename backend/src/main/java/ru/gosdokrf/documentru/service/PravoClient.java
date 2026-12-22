package ru.gosdokrf.documentru.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;

/**
 * Клиент официального API портала «Официальное опубликование правовых актов»
 * (publication.pravo.gov.ru). Документация: http://publication.pravo.gov.ru/help
 */
@Component
public class PravoClient {

    private static final Logger log = LoggerFactory.getLogger(PravoClient.class);
    private static final String USER_AGENT = "DocumentRU/1.0 (+https://document.ru; legal documents aggregator)";

    private final ObjectMapper objectMapper;
    private final String baseUrl;
    private final Duration timeout;
    private final HttpClient httpClient;

    public PravoClient(ObjectMapper objectMapper,
                       @Value("${app.pravo.base-url:http://publication.pravo.gov.ru}") String baseUrl,
                       @Value("${app.pravo.timeout-seconds:30}") int timeoutSeconds) {
        this.objectMapper = objectMapper;
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.timeout = Duration.ofSeconds(timeoutSeconds);
        this.httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(10))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    public String getBaseUrl() {
        return baseUrl;
    }

    public record DocumentItem(
            String id,
            String eoNumber,
            String publishDateShort,
            String viewDate,
            String complexName,
            String title,
            String jdRegNumber,
            String jdRegDate,
            Integer pagesCount,
            Long pdfFileLength,
            Long zipFileLength,
            Boolean hasSvg,
            String name,
            String number,
            String documentDate,
            String signatoryAuthorityId,
            String documentTypeId
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record DocumentPage(
            List<DocumentItem> items,
            long itemsTotalCount,
            int itemsPerPage,
            int currentPage,
            int pagesTotalCount
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record RefItem(String id, String name, Integer weight) {
    }

    public DocumentPage fetchDocuments(String block, int pageSize) {
        URI uri = UriComponentsBuilder.fromUriString(baseUrl + "/api/Documents")
                .queryParam("Block", block)
                .queryParam("PageSize", pageSize)
                .queryParam("Index", 1)
                .build().encode(StandardCharsets.UTF_8).toUri();
        return getJson(uri, new TypeReference<>() {
        });
    }

    public DocumentPage searchByName(String query, int pageSize) {
        URI uri = UriComponentsBuilder.fromUriString(baseUrl + "/api/Documents")
                .queryParam("Name", query)
                .queryParam("PageSize", pageSize)
                .queryParam("Index", 1)
                .build().encode(StandardCharsets.UTF_8).toUri();
        return getJson(uri, new TypeReference<>() {
        });
    }

    public List<RefItem> fetchDocumentTypes() {
        URI uri = URI.create(baseUrl + "/api/DocumentTypes");
        return getJson(uri, new TypeReference<>() {
        });
    }

    public List<RefItem> fetchSignatoryAuthorities() {
        URI uri = URI.create(baseUrl + "/api/SignatoryAuthorities");
        return getJson(uri, new TypeReference<>() {
        });
    }

    public byte[] downloadPdf(String eoNumber) {
        URI uri = UriComponentsBuilder.fromUriString(baseUrl + "/File/Pdf")
                .queryParam("eoNumber", eoNumber)
                .build().encode(StandardCharsets.UTF_8).toUri();
        HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(60))
                .header("User-Agent", USER_AGENT)
                .header("Accept", "application/pdf,*/*")
                .GET()
                .build();
        try {
            HttpResponse<byte[]> response = httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new PravoException("Официальный портал вернул код " + response.statusCode() + " при загрузке PDF");
            }
            byte[] body = response.body();
            if (body == null || body.length < 100) {
                throw new PravoException("Официальный портал вернул пустой PDF-файл");
            }
            return body;
        } catch (IOException ex) {
            throw new PravoException("Не удалось загрузить PDF с официального портала: " + ex.getMessage(), ex);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new PravoException("Загрузка PDF была прервана", ex);
        }
    }

    private <T> T getJson(URI uri, TypeReference<T> type) {
        HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(timeout)
                .header("User-Agent", USER_AGENT)
                .header("Accept", "application/json")
                .GET()
                .build();
        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                String body = response.body() == null ? "" : response.body();
                if (body.length() > 300) {
                    body = body.substring(0, 300);
                }
                log.warn("Pravo API error {} for {}: {}", response.statusCode(), uri, body);
                throw new PravoException("Официальный портал вернул код " + response.statusCode());
            }
            return objectMapper.readValue(response.body(), type);
        } catch (IOException ex) {
            throw new PravoException("Официальный портал недоступен: " + ex.getMessage(), ex);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new PravoException("Запрос к официальному порталу был прерван", ex);
        }
    }

    public static class PravoException extends RuntimeException {
        public PravoException(String message) {
            super(message);
        }

        public PravoException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
