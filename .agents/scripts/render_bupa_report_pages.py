#!/usr/bin/env python3
"""Render selected one-based annual-report pages for visual source verification."""

import argparse
from pathlib import Path

import fitz


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--pages", nargs="+", type=int, required=True)
    parser.add_argument("--zoom", type=float, default=1.5)
    args = parser.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    document = fitz.open(args.pdf)
    for page_number in args.pages:
        if page_number < 1 or page_number > document.page_count:
            raise ValueError(f"Page {page_number} is outside the 1-{document.page_count} range")
        page = document.load_page(page_number - 1)
        image = page.get_pixmap(matrix=fitz.Matrix(args.zoom, args.zoom), alpha=False)
        output = out_dir / f"page-{page_number:03d}.png"
        image.save(output)
        print(f"{output} ({page.rect.width:.0f}×{page.rect.height:.0f} pt)")


if __name__ == "__main__":
    main()
