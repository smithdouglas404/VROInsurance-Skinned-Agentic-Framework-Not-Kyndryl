#!/usr/bin/env python3
"""Extract every page of the supplied NextEra annual-report PDF and render review sheets."""

from __future__ import annotations

import argparse
import csv
import json
import os
import subprocess
from pathlib import Path

import pymupdf


DEFAULT_PDF = Path("attached_assets/2025_Annual_Report_1791942250845.pdf")
DEFAULT_OUT = Path(".agents/outputs/nextera-report")


def extract_page(document: pymupdf.Document, page_number: int, ocr_scale: float) -> dict:
    page = document.load_page(page_number)
    text_layer = page.get_text("text", sort=True)
    blocks = page.get_text("dict").get("blocks", [])
    image_blocks = [block for block in blocks if block.get("type") == 1]
    page_rect = page.rect
    page_area = max(1.0, page_rect.width * page_rect.height)
    image_area = sum(
        max(0.0, block["bbox"][2] - block["bbox"][0])
        * max(0.0, block["bbox"][3] - block["bbox"][1])
        for block in image_blocks
    )

    pixmap = page.get_pixmap(
        matrix=pymupdf.Matrix(ocr_scale, ocr_scale),
        colorspace=pymupdf.csGRAY,
        alpha=False,
    )
    ocr = subprocess.run(
        ["tesseract", "stdin", "stdout", "--psm", "3", "-l", "eng"],
        input=pixmap.tobytes("png"),
        capture_output=True,
        check=False,
        env={**os.environ, "OMP_THREAD_LIMIT": "1"},
        timeout=90,
    )
    if ocr.returncode != 0:
        raise RuntimeError(
            f"Tesseract failed on PDF page {page_number + 1}: "
            f"{ocr.stderr.decode('utf-8', errors='replace')[:500]}"
        )
    return {
        "page": page_number + 1,
        "text_layer": text_layer,
        "ocr_text": ocr.stdout.decode("utf-8", errors="replace"),
        "text_layer_chars": len(text_layer.strip()),
        "ocr_chars": len(ocr.stdout.strip()),
        "image_blocks": len(image_blocks),
        "image_area_ratio": round(min(1.0, image_area / page_area), 4),
    }


def render_contact_sheets(pdf: Path, out_dir: Path, pages_per_sheet: int = 12) -> int:
    document = pymupdf.open(pdf)
    cols = 4
    rows = (pages_per_sheet + cols - 1) // cols
    cell_width, cell_height = 180, 210
    sheet_width, sheet_height = cols * cell_width, rows * cell_height
    sheet_count = 0

    for start in range(0, document.page_count, pages_per_sheet):
        sheet = pymupdf.open()
        canvas = sheet.new_page(width=sheet_width, height=sheet_height)
        canvas.draw_rect(canvas.rect, color=(0.84, 0.86, 0.89), fill=(1, 1, 1))
        for offset in range(min(pages_per_sheet, document.page_count - start)):
            page_number = start + offset
            col, row = offset % cols, offset // cols
            x, y = col * cell_width, row * cell_height
            canvas.insert_text((x + 7, y + 17), f"PDF page {page_number + 1}", fontsize=9, color=(0.1, 0.14, 0.2))
            thumb = document.load_page(page_number).get_pixmap(
                matrix=pymupdf.Matrix(0.31, 0.31),
                colorspace=pymupdf.csRGB,
                alpha=False,
            )
            canvas.insert_image(
                pymupdf.Rect(x + 14, y + 23, x + cell_width - 14, y + cell_height - 7),
                stream=thumb.tobytes("png"),
                keep_proportion=True,
            )
            canvas.draw_rect(
                pymupdf.Rect(x + 11, y + 22, x + cell_width - 11, y + cell_height - 5),
                color=(0.75, 0.78, 0.82),
                width=0.5,
            )
        sheet_count += 1
        image = canvas.get_pixmap(matrix=pymupdf.Matrix(1, 1), alpha=False)
        image.save(out_dir / f"contact-sheet-{sheet_count:02d}.png")
        sheet.close()
    document.close()
    return sheet_count


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", type=Path, default=DEFAULT_PDF)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--ocr-scale", type=float, default=1.5)
    args = parser.parse_args()
    if not args.pdf.is_file():
        raise FileNotFoundError(args.pdf)

    args.out.mkdir(parents=True, exist_ok=True)
    pdf = pymupdf.open(args.pdf)
    records = []
    for page_number in range(pdf.page_count):
        records.append(extract_page(pdf, page_number, args.ocr_scale))
        if (page_number + 1) % 12 == 0 or page_number + 1 == pdf.page_count:
            print(f"OCR reviewed {page_number + 1}/{pdf.page_count} pages", flush=True)

    jsonl_path = args.out / "pages.jsonl"
    with jsonl_path.open("w", encoding="utf-8") as handle:
        for record in records:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")

    transcript_path = args.out / "all-pages.md"
    with transcript_path.open("w", encoding="utf-8") as handle:
        handle.write("# NextEra Energy 2025 annual report — page-by-page extraction\n\n")
        handle.write(f"Source: `{args.pdf}`. Pages: {len(records)}. Each page includes PDF text-layer output and a full-page Tesseract OCR pass.\n")
        for record in records:
            handle.write(f"\n\n## PDF page {record['page']}\n\n")
            handle.write(
                f"Extraction check: text layer {record['text_layer_chars']} chars; "
                f"OCR {record['ocr_chars']} chars; image blocks {record['image_blocks']}; "
                f"image-area ratio {record['image_area_ratio']}.\n\n"
            )
            handle.write("### OCR\n\n")
            handle.write(record["ocr_text"].strip() or "[OCR returned no text]")
            handle.write("\n\n### PDF text layer\n\n")
            handle.write(record["text_layer"].strip() or "[PDF text layer returned no text]")
            handle.write("\n")

    with (args.out / "page-review.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=["page", "text_layer_chars", "ocr_chars", "image_blocks", "image_area_ratio"],
        )
        writer.writeheader()
        writer.writerows(
            {key: record[key] for key in writer.fieldnames}
            for record in records
        )

    pdf.close()
    sheet_count = render_contact_sheets(args.pdf, args.out)
    manifest = {
        "source": str(args.pdf),
        "page_count": len(records),
        "ocr_pages_complete": len(records),
        "text_layer_total_chars": sum(record["text_layer_chars"] for record in records),
        "ocr_total_chars": sum(record["ocr_chars"] for record in records),
        "pages_with_no_ocr_text": [record["page"] for record in records if record["ocr_chars"] == 0],
        "pages_with_short_ocr_text": [record["page"] for record in records if record["ocr_chars"] < 100],
        "pages_with_weak_text_layer": [record["page"] for record in records if record["text_layer_chars"] < 100],
        "contact_sheets": sheet_count,
        "outputs": [str(jsonl_path), str(transcript_path), str(args.out / "page-review.csv")],
    }
    (args.out / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
