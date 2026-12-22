package ru.gosdokrf.documentru.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermission;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * OCR для сканированных официальных PDF (без текстового слоя).
 * На macOS используется системная Vision через нативную утилиту {@code ocr} (исходник — resources/ocr/ocr.swift).
 * Готовый бинарник ищется в tools/ocr; если его нет — однократно компилируется swiftc в кэш пользователя.
 */
@Service
public class OcrService {

    private static final Logger log = LoggerFactory.getLogger(OcrService.class);

    private static final Pattern CYRILLIC = Pattern.compile("[А-Яа-яЁё]");

    @Value("${app.ocr.enabled:true}")
    private boolean enabled;

    @Value("${app.ocr.binary:}")
    private String configuredBinary;

    @Value("${app.ocr.max-pages:8}")
    private int maxPages;

    @Value("${app.ocr.timeout-seconds:180}")
    private int timeoutSeconds;

    @Value("${app.ocr.max-chars:200000}")
    private int maxChars;

    private volatile Path resolvedBinary;
    private volatile boolean resolutionDone;

    /** Распознаёт текст сканированного PDF. Возвращает пустую строку, если OCR недоступен или не дал результата. */
    public String recognize(byte[] pdf, Integer pagesHint) {
        if (!enabled || pdf == null || pdf.length == 0) {
            return "";
        }
        Path binary = resolveBinary();
        if (binary == null) {
            return "";
        }
        int limit = maxPages;
        if (pagesHint != null && pagesHint > 0) {
            limit = Math.min(limit, Math.max(1, pagesHint));
        }
        Path workDir = null;
        try {
            workDir = Files.createTempDirectory("documentru-ocr-");
            Path pdfFile = workDir.resolve("source.pdf");
            Path outFile = workDir.resolve("out.txt");
            Path errFile = workDir.resolve("err.txt");
            Files.write(pdfFile, pdf);

            List<String> command = new ArrayList<>();
            command.add(binary.toAbsolutePath().toString());
            command.add(pdfFile.toAbsolutePath().toString());
            command.add(String.valueOf(limit));

            ProcessBuilder pb = new ProcessBuilder(command);
            pb.directory(workDir.toFile());
            pb.redirectOutput(outFile.toFile());
            pb.redirectError(errFile.toFile());
            Process process = pb.start();

            boolean finished = process.waitFor(Math.max(30, timeoutSeconds), TimeUnit.SECONDS);
            if (!finished) {
                process.destroyForcibly();
                process.waitFor(5, TimeUnit.SECONDS);
                log.warn("OCR не завершился за {} с (лимит {} стр.) — пропускаем", timeoutSeconds, limit);
                return "";
            }
            int exit = process.exitValue();
            if (exit != 0) {
                String err = readLimited(errFile, 2000);
                log.warn("OCR завершился с кодом {}: {}", exit, err.trim());
                return "";
            }
            String raw = Files.readString(outFile, StandardCharsets.UTF_8);
            String text = normalize(raw);
            if (text.length() > maxChars) {
                text = text.substring(0, maxChars) +
                        "\n\n[…распознанный текст сокращён для отображения. Полная версия — в официальном PDF…]";
            }
            return text;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return "";
        } catch (Exception ex) {
            log.warn("Ошибка OCR: {}", ex.getMessage());
            return "";
        } finally {
            deleteQuietly(workDir);
        }
    }

    private String normalize(String raw) {
        if (raw == null) {
            return "";
        }
        String text = raw.replace("\r\n", "\n").replace('\r', '\n')
                .replace('\u00a0', ' ')
                .replace("\u00ad", "");
        StringBuilder sb = new StringBuilder(text.length());
        boolean firstMeaningfulSeen = false;
        int blank = 0;
        for (String line : text.split("\n", -1)) {
            String norm = line.replaceAll("[ \\t]+$", "").replaceAll("^[ \\t]+", "").replaceAll("[ \\t]{2,}", " ");
            if (norm.isBlank()) {
                blank++;
                if (blank > 2 || sb.length() == 0) {
                    continue;
                }
                sb.append("\n");
                continue;
            }
            blank = 0;
            if (!firstMeaningfulSeen) {
                // Отбрасываем служебный шум распознавания (фрагменты герба, печатей) до первой строки с кириллицей.
                if (!CYRILLIC.matcher(norm).find()) {
                    continue;
                }
                firstMeaningfulSeen = true;
            }
            sb.append(norm).append("\n");
        }
        return sb.toString().trim();
    }

    private String readLimited(Path file, int maxBytes) {
        try {
            if (!Files.exists(file)) {
                return "";
            }
            byte[] all = Files.readAllBytes(file);
            int len = Math.min(all.length, maxBytes);
            return new String(all, 0, len, StandardCharsets.UTF_8);
        } catch (IOException ex) {
            return "";
        }
    }

    private void deleteQuietly(Path dir) {
        if (dir == null) {
            return;
        }
        try (var walk = Files.walk(dir)) {
            walk.sorted((a, b) -> b.getNameCount() - a.getNameCount()).forEach(p -> {
                try {
                    Files.deleteIfExists(p);
                } catch (IOException ignored) {
                    // временный каталог будет очищен ОС
                }
            });
        } catch (IOException ignored) {
            // ignore
        }
    }

    private Path resolveBinary() {
        if (resolutionDone) {
            return resolvedBinary;
        }
        synchronized (this) {
            if (resolutionDone) {
                return resolvedBinary;
            }
            resolvedBinary = doResolveBinary();
            resolutionDone = true;
            if (resolvedBinary != null) {
                log.info("OCR-утилита готова: {}", resolvedBinary);
            } else {
                log.info("OCR недоступен: будет использован только текстовый слой PDF");
            }
            return resolvedBinary;
        }
    }

    private Path doResolveBinary() {
        if (!isMac()) {
            return null;
        }
        List<Path> candidates = new ArrayList<>();
        if (configuredBinary != null && !configuredBinary.isBlank()) {
            candidates.add(Paths.get(configuredBinary.trim()));
        }
        candidates.add(Paths.get("tools", "ocr"));
        candidates.add(Paths.get("..", "tools", "ocr"));
        candidates.add(Paths.get("backend", "tools", "ocr"));
        for (Path candidate : candidates) {
            if (isExecutable(candidate)) {
                return candidate.toAbsolutePath().normalize();
            }
        }
        // Пробуем собрать из исходника во временный кэш (только macOS + swiftc).
        try {
            Path cacheDir = Paths.get(System.getProperty("user.home", System.getProperty("java.io.tmpdir")), ".cache", "documentru-ocr");
            Files.createDirectories(cacheDir);
            Path binary = cacheDir.resolve("ocr");
            if (isExecutable(binary)) {
                return binary;
            }
            ClassPathResource source = new ClassPathResource("ocr/ocr.swift");
            if (!source.exists()) {
                return null;
            }
            Path swiftFile = cacheDir.resolve("ocr.swift");
            try (InputStream in = source.getInputStream()) {
                Files.copy(in, swiftFile, StandardCopyOption.REPLACE_EXISTING);
            }
            ProcessBuilder pb = new ProcessBuilder("swiftc", "-O", swiftFile.toString(), "-o", binary.toString());
            pb.redirectErrorStream(true);
            Process process = pb.start();
            boolean ok = process.waitFor(180, TimeUnit.SECONDS);
            if (!ok) {
                process.destroyForcibly();
                return null;
            }
            if (process.exitValue() != 0) {
                log.warn("Не удалось скомпилировать OCR-утилиту (код {})", process.exitValue());
                return null;
            }
            try {
                Set<PosixFilePermission> perms = PosixFilePermissions.fromString("rwxr-xr-x");
                Files.setPosixFilePermissions(binary, perms);
            } catch (Exception ignored) {
                // не критично
            }
            return isExecutable(binary) ? binary : null;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return null;
        } catch (Exception ex) {
            log.warn("OCR-утилита недоступна: {}", ex.getMessage());
            return null;
        }
    }

    private boolean isMac() {
        return System.getProperty("os.name", "").toLowerCase(Locale.ROOT).contains("mac");
    }

    private boolean isExecutable(Path path) {
        return Files.isRegularFile(path) && Files.isExecutable(path);
    }
}
