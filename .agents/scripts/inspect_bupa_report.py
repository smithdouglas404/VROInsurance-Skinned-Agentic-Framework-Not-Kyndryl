from pathlib import Path
import re
import fitz

pdf_path = Path("attached_assets/bupa-group-2025-annual-report-and-accounts_1791697375463.pdf")
output_dir = Path("/tmp/bupa-report-visuals")
output_dir.mkdir(parents=True, exist_ok=True)

topics = {
    "highlights": (3, [r"financial highlights"]),
    "at_a_glance": (3, [r"bupa at a glance"]),
    "chair": (5, [r"chair.?s statement"]),
    "ceo": (7, [r"group ceo.?s review"]),
    "customer": (12, [r"spotlight on customer-centricity"]),
    "connected_care": (13, [r"spotlight on connected care"]),
    "sustainability": (22, [r"sustainability and esg"]),
    "risk": (28, [r"risk review"]),
    "nonfinancial": (33, [r"non-financial and sustainability"]),
    "global_segment_results": (15, [r"bupa global,? india and uk"]),
}

doc = fitz.open(pdf_path)
print(f"PDF pages: {doc.page_count}")
selected_pages = {}
for page_number, page in enumerate(doc, start=1):
    text = page.get_text("text")
    for topic, (minimum_page, patterns) in topics.items():
        if page_number < minimum_page:
            continue
        if topic not in selected_pages and any(re.search(p, text, re.IGNORECASE) for p in patterns):
            selected_pages[topic] = page_number
            excerpt = " ".join(text.split())[:500]
            print(f"{topic}: PDF page {page_number}: {excerpt}")

for topic, page_number in selected_pages.items():
    page = doc[page_number - 1]
    pix = page.get_pixmap(matrix=fitz.Matrix(1.5, 1.5), alpha=False)
    image_path = output_dir / f"{topic}-page-{page_number:03d}.png"
    pix.save(image_path)
    print(f"rendered: {image_path}")
