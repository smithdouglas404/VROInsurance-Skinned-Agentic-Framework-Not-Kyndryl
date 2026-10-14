"""Publish deterministic, PDF-page-numbered source text; never infer page labels."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
rows = [json.loads(line) for line in (root / ".agents/outputs/nextera-report/pages.jsonl").read_text().splitlines()]
assert [row["page"] for row in rows] == list(range(1, 145))
assert all(row["ocr_text"].strip() for row in rows)
out = root / "research/nextera-energy-onboarding/sources"
out.mkdir(parents=True, exist_ok=True)
header = """# NextEra Energy FY2025 annual report — complete OCR source

Source: attached_assets/2025_Annual_Report_1791942250845.pdf.
All 144 PDF pages were rendered and OCR-processed. All 12 contact sheets were visually inspected.
PDF page identifiers below are generated from the file order, never from printed footers.
This is uncorrected OCR evidence, not a claim that every table cell is manually verified.
Use SEC filing HTML to validate numbers before treating them as reported dashboard actuals.
Cover, intentionally blank pages, certifications, exhibits and back matter are retained.
"""
(out / "nee-fy2025-annual-report-ocr.md").write_text(header + "\n".join(
    f'\n## PDF page {row["page"]:03d}\n\n{row["ocr_text"]}' for row in rows
))
index = """# NextEra Energy FY2025 annual report — page coverage index

All 144 pages have OCR text and a rendered visual. The exact full text is in
[the complete PDF-page OCR source](nee-fy2025-annual-report-ocr.md).
The excerpts below are literal first text lines, not model-generated page summaries.
Original printed page numbers can differ from these PDF page identifiers.

| PDF page | OCR characters | Literal opening text |
|---|---:|---|
"""
for row in rows:
    opening = " / ".join(line.strip() for line in row["ocr_text"].splitlines() if line.strip())[:180]
    index += f'| {row["page"]} | {len(row["ocr_text"])} | {opening.replace("|", "/")} |\n'
(out / "nee-fy2025-annual-report-page-index.md").write_text(index)
print(json.dumps({"pages": len(rows), "ocr_characters": sum(len(row["ocr_text"]) for row in rows), "empty_pages": []}))
