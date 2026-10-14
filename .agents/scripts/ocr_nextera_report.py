from pathlib import Path
import shutil
import subprocess
from concurrent.futures import ProcessPoolExecutor, as_completed
import pymupdf


PDF = Path("attached_assets/2025_Annual_Report_1791942250845.pdf")
OUTPUT = Path("/tmp/nextera-2025-annual-report-ocr.txt")
_DOC = None


def initialize_worker(pdf_path):
    global _DOC
    _DOC = pymupdf.open(pdf_path)


def ocr_page(page_no):
    page = _DOC[page_no - 1]
    pix = page.get_pixmap(matrix=pymupdf.Matrix(2.0, 2.0), alpha=False)
    result = subprocess.run(
        [
            "tesseract",
            "stdin",
            "stdout",
            "-l",
            "eng",
            "--psm",
            "3",
            "-c",
            "preserve_interword_spaces=1",
        ],
        input=pix.tobytes("png"),
        capture_output=True,
        check=False,
    )
    if result.returncode:
        raise RuntimeError(
            f"OCR failed on page {page_no}: "
            + result.stderr.decode("utf-8", errors="replace")
        )
    return page_no, result.stdout.decode("utf-8", errors="replace")


if not PDF.is_file():
    raise FileNotFoundError(PDF)
if not shutil.which("tesseract"):
    raise RuntimeError("Tesseract is not available in PATH")

page_count = len(pymupdf.open(PDF))
results = {}
with ProcessPoolExecutor(
    max_workers=4,
    initializer=initialize_worker,
    initargs=(str(PDF),),
) as pool:
    futures = [pool.submit(ocr_page, page_no) for page_no in range(1, page_count + 1)]
    for count, future in enumerate(as_completed(futures), start=1):
        page_no, text = future.result()
        results[page_no] = text
        if count % 10 == 0:
            print(f"OCR processed {count}/{page_count} pages", flush=True)

with OUTPUT.open("w", encoding="utf-8") as stream:
    for page_no in range(1, page_count + 1):
        stream.write(f"\n\n===== PDF PAGE {page_no} =====\n{results[page_no]}")

print(f"Completed {page_count} pages: {OUTPUT}", flush=True)
