from pathlib import Path

import pymupdf


ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / ".agents" / "outputs"
OUTPUT.mkdir(parents=True, exist_ok=True)
FILES = [
    "attached_assets/1_Prudential-AR2025_1790690021754.pdf",
    "attached_assets/3_508_Prudential_Strategy_Update_Presentation_Aug_2026_1790690021754.pdf",
]

for relative_path in FILES:
    path = ROOT / relative_path
    document = pymupdf.open(path)
    page = document[0]
    print(f"\n--- {relative_path} ---")
    print("pages:", len(document), "page size:", page.rect)
    print("page 1 text:", page.get_text()[:1200].replace("\n", " | "))
    print("page 1 images:", page.get_images(full=True))
    print("page 1 drawings:", len(page.get_drawings()))
    image_path = OUTPUT / (path.stem + "-cover.png")
    page.get_pixmap(matrix=pymupdf.Matrix(2.5, 2.5), alpha=False).save(image_path)
    print("rendered:", image_path.relative_to(ROOT))

    if "Strategy_Update" in path.name:
        logo_path = OUTPUT / "prudential-logo-draft.png"
        page.get_pixmap(
            matrix=pymupdf.Matrix(6, 6),
            clip=pymupdf.Rect(28, 24, 205, 88),
            alpha=False,
        ).save(logo_path)
        print("logo crop:", logo_path.relative_to(ROOT))