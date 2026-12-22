package ru.gosdokrf.documentru.service;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.poi.xwpf.usermodel.ParagraphAlignment;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFFooter;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFRun;
import org.apache.poi.wp.usermodel.HeaderFooterType;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTPageMar;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTPageSz;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTSectPr;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTSimpleField;
import org.springframework.stereotype.Service;
import ru.gosdokrf.documentru.web.ApiException;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigInteger;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Экспорт пользовательских документов в PDF (PDFBox, шрифты PT Sans) и DOCX (Apache POI).
 */
@Service
public class ExportService {

    private static final String FONT_REGULAR = "/fonts/PT_Sans-Web-Regular.ttf";
    private static final String FONT_BOLD = "/fonts/PT_Sans-Web-Bold.ttf";

    private static final float PAGE_W = PDRectangle.A4.getWidth();
    private static final float PAGE_H = PDRectangle.A4.getHeight();
    private static final float MARGIN_LEFT = 66f;
    private static final float MARGIN_RIGHT = 42f;
    private static final float MARGIN_TOP = 56f;
    private static final float MARGIN_BOTTOM = 56f;
    private static final float CONTENT_W = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT;
    private static final float BODY_SIZE = 11.5f;
    private static final float LINE_HEIGHT = 17.2f;
    private static final float TITLE_SIZE = 13.5f;

    private static final Color GRAY = new Color(120, 128, 120);
    private static final String SAFE_PUNCTUATION = " .,;:!?…-–—()\"'«»„“”‘’[]{}<>/\\|@#$%^&*+=~_`№₽°±§•·";

    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm");

    // =====================================================================
    //  PDF
    // =====================================================================

    public byte[] toPdf(String title, String content) {
        String safeTitle = title == null || title.isBlank() ? "Документ" : title.trim();
        if (content == null || content.isBlank()) {
            throw ApiException.badRequest("Документ пуст — нечего экспортировать");
        }
        try (PDDocument doc = new PDDocument(); InputStream reg = font(FONT_REGULAR); InputStream bold = font(FONT_BOLD)) {
            PDType0Font regular = PDType0Font.load(doc, reg, true);
            PDType0Font boldFont = PDType0Font.load(doc, bold, true);

            doc.getDocumentInformation().setTitle(safeTitle);
            doc.getDocumentInformation().setAuthor("Документ.ru");
            doc.getDocumentInformation().setCreator("Документ.ru");
            doc.getDocumentInformation().setSubject("Юридический документ, сформированный на платформе «Документ.ru»");

            List<Block> blocks = layout(content);
            List<PDPage> pages = new ArrayList<>();
            PDPage page = new PDPage(PDRectangle.A4);
            pages.add(page);
            doc.addPage(page);
            PDPageContentStream cs = new PDPageContentStream(doc, page);
            float y = PAGE_H - MARGIN_TOP;
            boolean firstBlock = true;

            for (Block block : blocks) {
                float spaceBefore = firstBlock ? 0 : block.spaceBefore;
                float spaceAfter = block.spaceAfter;
                PDType0Font font = block.bold ? boldFont : regular;
                float size = block.fontSize;
                float lh = block.lineHeight;
                if (y - spaceBefore - lh < MARGIN_BOTTOM) {
                    cs.close();
                    page = new PDPage(PDRectangle.A4);
                    pages.add(page);
                    doc.addPage(page);
                    cs = new PDPageContentStream(doc, page);
                    y = PAGE_H - MARGIN_TOP;
                    spaceBefore = 0;
                }
                y -= spaceBefore;
                firstBlock = false;

                if (block.lines.isEmpty()) {
                    y -= size;
                    continue;
                }
                for (int i = 0; i < block.lines.size(); i++) {
                    String line = block.lines.get(i);
                    if (y - lh < MARGIN_BOTTOM) {
                        cs.close();
                        page = new PDPage(PDRectangle.A4);
                        pages.add(page);
                        doc.addPage(page);
                        cs = new PDPageContentStream(doc, page);
                        y = PAGE_H - MARGIN_TOP;
                    }
                    y -= lh;
                    float textWidth = width(font, size, line);
                    float x;
                    if (block.align == Align.CENTER) {
                        x = (PAGE_W - textWidth) / 2f;
                    } else if (block.align == Align.RIGHT) {
                        x = PAGE_W - MARGIN_RIGHT - textWidth;
                    } else {
                        x = MARGIN_LEFT + (block.indent > 0 && i == 0 ? block.indent : 0);
                    }
                    draw(cs, font, size, line, x, y, new Color(28, 32, 28));
                }
                y -= spaceAfter;
            }
            cs.close();

            // Колонтитулы
            String shortTitle = sanitize(safeTitle);
            if (shortTitle.length() > 95) {
                shortTitle = shortTitle.substring(0, 92) + "…";
            }
            int total = pages.size();
            for (int i = 0; i < total; i++) {
                PDPage p = pages.get(i);
                try (PDPageContentStream foot = new PDPageContentStream(doc, p, PDPageContentStream.AppendMode.APPEND, true, true)) {
                    if (i > 0) {
                        draw(foot, regular, 8f, shortTitle, MARGIN_LEFT, PAGE_H - 30f, GRAY);
                        draw(foot, regular, 8f, "Документ.ru", PAGE_W - MARGIN_RIGHT - width(regular, 8f, "Документ.ru"), PAGE_H - 30f, GRAY);
                    }
                    draw(foot, regular, 8f, "Сформировано на платформе «Документ.ru» · " + LocalDateTime.now().format(STAMP),
                            MARGIN_LEFT, 30f, GRAY);
                    String pageLabel = "Страница " + (i + 1) + " из " + total;
                    draw(foot, regular, 8f, pageLabel, PAGE_W - MARGIN_RIGHT - width(regular, 8f, pageLabel), 30f, GRAY);
                    foot.setStrokingColor(new Color(214, 220, 214));
                    foot.setLineWidth(0.5f);
                    foot.moveTo(MARGIN_LEFT, 42f);
                    foot.lineTo(PAGE_W - MARGIN_RIGHT, 42f);
                    foot.stroke();
                }
            }

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            doc.save(out);
            return out.toByteArray();
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Не удалось сформировать PDF: " + ex.getMessage(), ex);
        }
    }

    private InputStream font(String path) {
        InputStream in = ExportService.class.getResourceAsStream(path);
        if (in == null) {
            throw new IllegalStateException("Не найден шрифт " + path);
        }
        return in;
    }

    private void draw(PDPageContentStream cs, PDType0Font font, float size, String text, float x, float y, Color color) throws Exception {
        String safe = sanitize(text);
        if (safe.isBlank()) {
            return;
        }
        cs.beginText();
        cs.setFont(font, size);
        cs.setNonStrokingColor(color);
        cs.newLineAtOffset(x, y);
        try {
            cs.showText(safe);
        } catch (IllegalArgumentException ex) {
            cs.showText(safe.replaceAll("[^\\p{IsCyrillic}\\p{IsLatin}0-9" + java.util.regex.Pattern.quote(SAFE_PUNCTUATION) + "]", " "));
        }
        cs.endText();
    }

    private float width(PDType0Font font, float size, String text) throws Exception {
        return font.getStringWidth(sanitize(text)) / 1000f * size;
    }

    static String sanitize(String text) {
        if (text == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder(text.length());
        text.codePoints().forEach(cp -> {
            if (cp == '\t') {
                sb.append(' ');
            } else if (cp < 32) {
                // пропускаем управляющие символы
            } else if (Character.isLetterOrDigit(cp) || SAFE_PUNCTUATION.indexOf(cp) >= 0) {
                sb.appendCodePoint(cp);
            } else {
                sb.append(' ');
            }
        });
        return sb.toString();
    }

    // ---------- Разметка текста ----------

    enum Align {LEFT, CENTER, RIGHT, JUSTIFY}

    static class Block {
        final List<String> lines;
        final boolean bold;
        final float fontSize;
        final Align align;
        final float spaceBefore;
        final float spaceAfter;
        final float indent;
        final float lineHeight;

        Block(List<String> lines, boolean bold, float fontSize, Align align, float spaceBefore, float spaceAfter, float indent, float lineHeight) {
            this.lines = lines;
            this.bold = bold;
            this.fontSize = fontSize;
            this.align = align;
            this.spaceBefore = spaceBefore;
            this.spaceAfter = spaceAfter;
            this.indent = indent;
            this.lineHeight = lineHeight;
        }
    }

    /**
     * Преобразует обычный текст в последовательность абзацев с выравниванием.
     * Заголовки (первая строка и строки ВЕРХНИМ РЕГИСТРОМ) центрируются и выделяются полужирным,
     * нумерованные разделы — полужирные по левому краю, длинные абзацы — по ширине.
     */
    List<Block> layout(String content) {
        String normalized = content.replace("\r\n", "\n").replace('\r', '\n');
        String[] rawLines = normalized.split("\n", -1);
        List<Block> blocks = new ArrayList<>();
        boolean seenFirst = false;
        float wrapWidth = CONTENT_W;
        for (String raw : rawLines) {
            String line = raw.stripTrailing().replace('\u00a0', ' ');
            String trimmed = line.trim();
            if (trimmed.isEmpty()) {
                blocks.add(new Block(List.of(), false, BODY_SIZE, Align.LEFT, 0, 9f, 0, LINE_HEIGHT));
                continue;
            }
            boolean first = !seenFirst;
            seenFirst = true;
            boolean upper = isUpperHeading(trimmed);
            boolean section = isSectionHeading(trimmed);
            boolean heading = first || upper || section;
            if (heading) {
                float size = first ? TITLE_SIZE : (section && !upper ? BODY_SIZE + 0.5f : BODY_SIZE + 1f);
                List<String> lines = wrapStatic(trimmed, size, CONTENT_W * 0.72f, size * 0.56f);
                float before = first ? 0 : (section && !upper ? 10f : 7f);
                blocks.add(new Block(lines, true, size, Align.CENTER, before, section && !upper ? 2f : 5f, 0, size * 1.45f));
                continue;
            }
            boolean dash = trimmed.startsWith("—") || trimmed.startsWith("–") || trimmed.startsWith("•") || trimmed.startsWith("- ");
            boolean shortLine = trimmed.length() < 60;
            Align align = (dash || shortLine) ? Align.LEFT : Align.JUSTIFY;
            float indent = 0;
            List<String> lines = wrapStatic(trimmed, BODY_SIZE, wrapWidth - indent, widthPerChar(BODY_SIZE));
            blocks.add(new Block(lines, false, BODY_SIZE, align, 0, 2f, indent, LINE_HEIGHT));
        }
        return blocks;
    }

    private float widthPerChar(float size) {
        return size * 0.5f;
    }

    private static boolean isUpperHeading(String line) {
        if (line.length() > 150 || line.contains("___")) {
            return false;
        }
        int letters = 0;
        int upper = 0;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (Character.isLetter(c)) {
                letters++;
                if (Character.isUpperCase(c)) {
                    upper++;
                }
            }
        }
        if (letters < 3) {
            return false;
        }
        double ratio = (double) upper / letters;
        return ratio >= 0.9;
    }

    private static boolean isSectionHeading(String line) {
        if (line.length() > 140) {
            return false;
        }
        if (!line.matches("^\\d{1,2}(\\.\\d{1,2})?\\.?\\s+[А-ЯЁA-Z].*")) {
            return false;
        }
        // Раздел: «1. ПРЕДМЕТ ДОГОВОРА» или «1. Предмет договора» — короткая строка без точки в конце
        return line.length() < 90 && !line.endsWith(".");
    }

    /**
     * Перенос текста по словам. Ширина символа оценивается как 0.5em — этого достаточно
     * для последующей точной отрисовки (строки центрируются/выравниваются по фактической ширине).
     */
    private List<String> wrapStatic(String text, float size, float maxWidth, float avgCharWidth) {
        String clean = sanitize(text).trim().replaceAll("\\s+", " ");
        if (clean.isEmpty()) {
            return List.of();
        }
        int maxChars = Math.max(20, (int) Math.floor(maxWidth / avgCharWidth));
        List<String> result = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        for (String word : clean.split(" ")) {
            if (cur.length() == 0) {
                if (word.length() > maxChars && !word.contains("___")) {
                    result.addAll(hardSplit(word, maxChars));
                } else {
                    cur.append(word);
                }
            } else if (cur.length() + 1 + word.length() <= maxChars) {
                cur.append(' ').append(word);
            } else {
                result.add(cur.toString());
                cur.setLength(0);
                if (word.length() > maxChars) {
                    result.addAll(hardSplit(word, maxChars));
                } else {
                    cur.append(word);
                }
            }
        }
        if (cur.length() > 0) {
            result.add(cur.toString());
        }
        return result;
    }

    private List<String> hardSplit(String word, int maxChars) {
        List<String> parts = new ArrayList<>();
        int i = 0;
        while (i < word.length()) {
            parts.add(word.substring(i, Math.min(word.length(), i + maxChars)));
            i += maxChars;
        }
        return parts;
    }

    // =====================================================================
    //  DOCX
    // =====================================================================

    public byte[] toDocx(String title, String content) {
        String safeTitle = title == null || title.isBlank() ? "Документ" : title.trim();
        if (content == null || content.isBlank()) {
            throw ApiException.badRequest("Документ пуст — нечего экспортировать");
        }
        try (XWPFDocument doc = new XWPFDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            doc.getProperties().getCoreProperties().setTitle(safeTitle);
            doc.getProperties().getCoreProperties().setCreator("Документ.ru");

            CTSectPr sectPr = doc.getDocument().getBody().isSetSectPr()
                    ? doc.getDocument().getBody().getSectPr()
                    : doc.getDocument().getBody().addNewSectPr();
            CTPageSz pageSz = sectPr.isSetPgSz() ? sectPr.getPgSz() : sectPr.addNewPgSz();
            pageSz.setW(BigInteger.valueOf(11906));
            pageSz.setH(BigInteger.valueOf(16838));
            CTPageMar mar = sectPr.isSetPgMar() ? sectPr.getPgMar() : sectPr.addNewPgMar();
            mar.setLeft(BigInteger.valueOf(1701));
            mar.setRight(BigInteger.valueOf(850));
            mar.setTop(BigInteger.valueOf(1134));
            mar.setBottom(BigInteger.valueOf(1134));
            mar.setHeader(BigInteger.valueOf(567));
            mar.setFooter(BigInteger.valueOf(567));

            String normalized = content.replace("\r\n", "\n").replace('\r', '\n');
            boolean seenFirst = false;
            for (String raw : normalized.split("\n", -1)) {
                String trimmed = raw.stripTrailing().replace('\u00a0', ' ').trim();
                XWPFParagraph p = doc.createParagraph();
                p.setSpacingAfter(0);
                p.setSpacingBefore(0);
                if (trimmed.isEmpty()) {
                    XWPFRun empty = p.createRun();
                    empty.setFontFamily("Times New Roman");
                    empty.setFontSize(12);
                    empty.setText(" ");
                    p.setSpacingAfter(100);
                    continue;
                }
                boolean first = !seenFirst;
                seenFirst = true;
                boolean upper = isUpperHeading(trimmed);
                boolean section = isSectionHeading(trimmed);
                boolean heading = first || upper || section;
                XWPFRun run = p.createRun();
                run.setFontFamily("Times New Roman");
                run.setFontFamily("Times New Roman", XWPFRun.FontCharRange.eastAsia);
                run.setFontFamily("Times New Roman", XWPFRun.FontCharRange.cs);
                run.setText(trimmed);
                p.setSpacingBetween(1.15, org.apache.poi.xwpf.usermodel.LineSpacingRule.AUTO);
                if (heading) {
                    p.setAlignment(ParagraphAlignment.CENTER);
                    run.setBold(true);
                    run.setFontSize(first ? 14 : 12);
                    p.setSpacingBefore(first ? 0 : 140);
                    p.setSpacingAfter(first ? 200 : 100);
                } else {
                    boolean dash = trimmed.startsWith("—") || trimmed.startsWith("–") || trimmed.startsWith("•") || trimmed.startsWith("- ");
                    boolean shortLine = trimmed.length() < 60;
                    p.setAlignment(dash || shortLine ? ParagraphAlignment.LEFT : ParagraphAlignment.BOTH);
                    run.setFontSize(12);
                    p.setSpacingAfter(40);
                }
            }

            XWPFFooter footer = doc.createFooter(HeaderFooterType.DEFAULT);
            XWPFParagraph fp = footer.createParagraph();
            fp.setAlignment(ParagraphAlignment.CENTER);
            XWPFRun fr = fp.createRun();
            fr.setFontFamily("Times New Roman");
            fr.setFontSize(9);
            fr.setColor("788078");
            fr.setText("Сформировано на платформе «Документ.ru» · стр. ");
            CTSimpleField pageField = fp.getCTP().addNewFldSimple();
            pageField.setInstr(" PAGE ");
            org.openxmlformats.schemas.wordprocessingml.x2006.main.CTR fldRun = pageField.addNewR();
            org.openxmlformats.schemas.wordprocessingml.x2006.main.CTText fldText = fldRun.addNewT();
            fldText.setStringValue("1");

            doc.write(out);
            return out.toByteArray();
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Не удалось сформировать DOCX: " + ex.getMessage(), ex);
        }
    }

    public static String safeFileName(String title, String extension) {
        String base = title == null || title.isBlank() ? "document" : title.trim();
        base = base.replaceAll("[\\\\/:*?\"<>|\\r\\n\\t]+", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (base.length() > 80) {
            base = base.substring(0, 80).trim();
        }
        if (base.isBlank()) {
            base = "document";
        }
        return base + "." + extension;
    }

    public static String normalizeLocale(String v) {
        return v == null ? "" : v.toLowerCase(Locale.ROOT);
    }
}
