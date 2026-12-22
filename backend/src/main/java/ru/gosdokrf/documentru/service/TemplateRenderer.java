package ru.gosdokrf.documentru.service;

import ru.gosdokrf.documentru.dto.Dtos;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class TemplateRenderer {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{\\s*([A-ZА-ЯЁ0-9_]+)\\s*}}");
    private static final DateTimeFormatter RU_DATE = DateTimeFormatter.ofPattern("dd.MM.yyyy");
    public static final String BLANK = "________________";

    private TemplateRenderer() {
    }

    public static Map<String, String> defaultValues(List<Dtos.FieldDef> defs) {
        Map<String, String> values = new LinkedHashMap<>();
        if (defs == null) {
            return values;
        }
        for (Dtos.FieldDef def : defs) {
            String v = def.defaultValue();
            if (v == null) {
                v = "";
            }
            if ("today".equalsIgnoreCase(v)) {
                v = LocalDate.now().toString();
            }
            values.put(def.key(), v);
        }
        return values;
    }

    public static String render(String raw, Map<String, String> fields, List<Dtos.FieldDef> defs) {
        if (raw == null) {
            return "";
        }
        Map<String, Dtos.FieldDef> byKey = new LinkedHashMap<>();
        if (defs != null) {
            for (Dtos.FieldDef def : defs) {
                byKey.put(def.key(), def);
            }
        }
        Map<String, String> values = fields == null ? Map.of() : fields;
        Matcher matcher = PLACEHOLDER.matcher(raw);
        StringBuilder sb = new StringBuilder();
        while (matcher.find()) {
            String key = matcher.group(1);
            String value = values.get(key);
            if (value != null) {
                value = value.trim();
            }
            if (value == null || value.isEmpty()) {
                value = BLANK;
            } else {
                Dtos.FieldDef def = byKey.get(key);
                if (def != null && "date".equals(def.type())) {
                    value = formatDate(value);
                }
            }
            matcher.appendReplacement(sb, Matcher.quoteReplacement(value));
        }
        matcher.appendTail(sb);
        return sb.toString();
    }

    public static String formatDate(String value) {
        String v = value.trim();
        try {
            return LocalDate.parse(v).format(RU_DATE);
        } catch (DateTimeParseException ignored) {
            return v;
        }
    }

    public static List<String> missingRequired(List<Dtos.FieldDef> defs, Map<String, String> fields) {
        List<String> missing = new ArrayList<>();
        if (defs == null) {
            return missing;
        }
        Map<String, String> values = fields == null ? Map.of() : fields;
        for (Dtos.FieldDef def : defs) {
            if (!def.required()) {
                continue;
            }
            String value = values.get(def.key());
            if (value == null || value.isBlank() || value.contains(BLANK)) {
                missing.add(def.key());
            }
        }
        return missing;
    }
}
