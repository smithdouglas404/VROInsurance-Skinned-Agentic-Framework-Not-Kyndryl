from pathlib import Path
import re
import pymupdf


PDF = Path("attached_assets/2025_Annual_Report_1791942250845.pdf")
OUT = Path(".agents/outputs/nextera-2025-annual-report")
TEXT_OUT = Path("/tmp/nextera-2025-annual-report.txt")
OUT.mkdir(parents=True, exist_ok=True)

if not PDF.is_file():
    raise FileNotFoundError(PDF)

doc = pymupdf.open(PDF)
page_texts = [page.get_text("text", sort=True) for page in doc]

with TEXT_OUT.open("w", encoding="utf-8") as stream:
    for number, text in enumerate(page_texts, start=1):
        stream.write(f"\n\n===== PDF PAGE {number} =====\n{text}")

topic_patterns = {
    "cover": [r"nextera energy", r"annual report"],
    "financial_highlights": [r"financial highlights", r"key financial"],
    "management_discussion": [r"management.?s discussion and analysis", r"item 7"],
    "risk_factors": [r"item 1a\.? risk factors", r"risk factors"],
    "fpl_segment": [r"florida power\s*&\s*light company", r"florida power and light"],
    "energy_resources_segment": [r"nextera energy resources", r"energy resources segment"],
    "financial_statements": [r"consolidated statements of income", r"consolidated balance sheets"],
    "sustainability_climate": [r"sustainability", r"climate change", r"greenhouse gas"],
    "regulation": [r"federal energy regulatory commission", r"public service commission"],
    "governance": [r"board of directors", r"executive officers"],
}

selected = {}
for topic, patterns in topic_patterns.items():
    for i, text in enumerate(page_texts):
        if any(re.search(pattern, text, re.I) for pattern in patterns):
            selected[topic] = i
            break

selected.setdefault("first_page", 0)
selected.setdefault("last_page", len(doc) - 1)
rendered_pages = set()
for label, index in selected.items():
    if index in rendered_pages:
        continue
    rendered_pages.add(index)
    page = doc[index]
    pix = page.get_pixmap(matrix=pymupdf.Matrix(1.35, 1.35), alpha=False)
    pix.save(OUT / f"page-{index + 1:03d}-{label}.png")

with (OUT / "page-index.tsv").open("w", encoding="utf-8") as stream:
    stream.write("pdf_page\tchars\tfirst_lines\n")
    for i, text in enumerate(page_texts, start=1):
        lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines() if line.strip()]
        preview = " | ".join(lines[:3]).replace("\t", " ")
        stream.write(f"{i}\t{len(text)}\t{preview}\n")

print(f"pages={len(doc)}; extracted_text={TEXT_OUT}; rendered_pages={OUT}")
for topic, index in selected.items():
    print(f"{topic}: pdf page {index + 1}")
