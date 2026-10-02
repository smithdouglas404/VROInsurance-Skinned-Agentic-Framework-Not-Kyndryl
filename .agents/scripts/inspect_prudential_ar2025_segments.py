from pathlib import Path
import re
import pymupdf


PDF_PATH = Path("attached_assets/Prudential-AR2025_1790955638770.pdf")
OUTPUT_DIR = Path(".agents/outputs")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

doc = pymupdf.open(PDF_PATH)
needles = (
    "adjusted operating income before income taxes",
    "adjusted operating income",
    "reportable segments",
    "retirement strategies",
    "group insurance",
    "individual life",
    "international businesses",
    "pgim",
)

print(f"pages={doc.page_count}")
for page_number, page in enumerate(doc, start=1):
    text = re.sub(r"\s+", " ", page.get_text("text")).strip()
    lowered = text.lower()
    hits = [needle for needle in needles if needle in lowered]
    if not hits:
        continue
    if "adjusted operating income before income taxes" in lowered or (
        "adjusted operating income" in lowered
        and sum(name in lowered for name in (
            "retirement strategies",
            "group insurance",
            "individual life",
            "international businesses",
            "pgim",
        )) >= 3
    ):
        print(f"\nPAGE {page_number}: {', '.join(hits)}")
        for needle in hits:
            index = lowered.find(needle)
            if index >= 0:
                print(f"  {needle}: {text[max(0, index - 180):index + 520]}")
        image_path = OUTPUT_DIR / f"prudential_ar2025_page_{page_number:03}.png"
        page.get_pixmap(matrix=pymupdf.Matrix(2, 2), alpha=False).save(image_path)
        print(f"  rendered={image_path}")