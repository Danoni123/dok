// Распознавание текста в сканированных PDF через Vision (macOS 11+).
// Использование: ocr <путь-к-pdf> [максимум страниц]
// Результат печатается в stdout (UTF-8): текст страниц, разделённых пустой строкой.

import Foundation
import PDFKit
import Vision
import AppKit

let args = CommandLine.arguments
guard args.count >= 2 else {
    fputs("usage: ocr <pdf> [maxPages]\n", stderr)
    exit(2)
}
let url = URL(fileURLWithPath: args[1])
let maxPages = args.count >= 3 ? (Int(args[2]) ?? 8) : 8
guard let doc = PDFDocument(url: url) else {
    fputs("cannot open pdf\n", stderr)
    exit(3)
}
let total = doc.pageCount
guard total > 0 else {
    fputs("empty pdf\n", stderr)
    exit(4)
}
let limit = min(total, max(1, maxPages))
var pages: [String] = []

for i in 0..<limit {
    autoreleasepool {
        guard let page = doc.page(at: i) else { return }
        let bounds = page.bounds(for: .mediaBox)
        let scale: CGFloat = 2.2
        let w = Int(bounds.width * scale)
        let h = Int(bounds.height * scale)
        guard w > 0, h > 0,
              let ctx = CGContext(
                data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                space: CGColorSpaceCreateDeviceRGB(),
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
              ) else { return }
        ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
        ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
        ctx.interpolationQuality = .high
        ctx.scaleBy(x: scale, y: scale)
        page.draw(with: .mediaBox, to: ctx)
        guard let cg = ctx.makeImage() else { return }

        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["ru-RU", "en-US"]
        request.usesLanguageCorrection = true
        request.automaticallyDetectsLanguage = false
        let handler = VNImageRequestHandler(cgImage: cg, options: [:])
        do {
            try handler.perform([request])
        } catch {
            return
        }
        let obs = (request.results ?? []).filter { $0.topCandidates(1).first != nil }
        let sorted = obs.sorted { a, b in
            let ya = a.boundingBox.midY
            let yb = b.boundingBox.midY
            if abs(ya - yb) > 0.010 { return ya > yb }
            return a.boundingBox.minX < b.boundingBox.minX
        }
        var lines: [String] = []
        for o in sorted {
            if let c = o.topCandidates(1).first {
                let s = c.string.trimmingCharacters(in: .whitespacesAndNewlines)
                if !s.isEmpty { lines.append(s) }
            }
        }
        if !lines.isEmpty {
            pages.append(lines.joined(separator: "\n"))
        }
    }
}

if pages.isEmpty {
    exit(5)
}
var result = pages.joined(separator: "\n\n")
if total > limit {
    result += "\n\n[…автоматически распознаны первые \(limit) стр. из \(total). Полный текст — в оригинале PDF…]"
}
FileHandle.standardOutput.write((result + "\n").data(using: .utf8)!)
