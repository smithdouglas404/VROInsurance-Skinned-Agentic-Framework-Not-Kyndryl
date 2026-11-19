"""Index the complete existing report without changing the PDF or its original extractions."""
import hashlib
import json
from pathlib import Path
import pymupdf

source = Path("attached_assets/bupa-group-2025-annual-report-and-accounts_1791697375463.pdf")
document = pymupdf.open(source)

def section(page):
    if page < 1: return "Cover and contents"
    if page <= 15: return "Strategy and performance"
    if page <= 17: return "Clinical care"
    if page <= 19: return "People and culture"
    if page <= 25 or 31 <= page <= 36: return "Sustainability and ESG"
    if page <= 30: return "Risk management"
    if page <= 66: return "Governance"
    if page <= 157: return "Financial statements and notes"
    return "Glossary"

pages = []
sections = {}
for index, page in enumerate(document):
    printed = index - 1
    # Some embedded bullet glyphs extract as NUL. PostgreSQL JSONB rejects NUL;
    # remove nonprinting control glyphs, never numeric/text content.
    raw = "".join(c for c in page.get_text() if ord(c)>=32 or c in "\n\t")
    text = "\n".join(line.strip() for line in raw.splitlines() if line.strip())
    chapter = section(printed)
    sections[chapter] = sections.get(chapter, 0) + 1
    pages.append({"pdfPage": index + 1, "printedPage": printed if printed > 0 else None,
                  "section": chapter, "text": text})
print(json.dumps({"sourceHash": hashlib.sha256(source.read_bytes()).hexdigest(),
                  "pageCount": len(document), "sections": sections, "pages": pages}, ensure_ascii=False))
