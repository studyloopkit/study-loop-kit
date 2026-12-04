#!/usr/bin/env python3
"""Ingest textbook PDFs, exam photos, and figure crops for a subject.

Usage:
  python3 tools/ingest_sources.py <subject_dir> [--dpi 150] [--force]
  python3 tools/ingest_sources.py <subject_dir> --crop page.jpg x,y,w,h out.jpg

Behavior:
  - Rasterizes PDFs in sources/book/ and sources/exams/ using the first available
    backend: the kit's own PDF reader (tools/slk_pdf.py: scanned pages' own JPEGs, macOS PDFKit,
    PyMuPDF, pdftoppm; nothing to install) -> PyMuPDF (fitz) -> pdftoppm -> macOS Swift PDFKit -> sips (page 1).

The older round's tool (skills/source-curator). A folder of all the books and exams for the auto-mode packs goes
through `python3 slk.py digest` (tools/slk_library.py, contract section 8.14) instead.
  - Crops requested regions (pixels or 0..1 normalized fractions) into sources/crops/.
  - Indexes all book pages, exam images, and crops into sources/manifest.json.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def _get_image_size(img_path: Path) -> tuple[Optional[int], Optional[int]]:
    try:
        from PIL import Image  # type: ignore

        with Image.open(img_path) as im:
            return int(im.width), int(im.height)
    except Exception:
        pass

    sips = shutil.which("sips")
    if sips:
        try:
            out = subprocess.check_output(
                [sips, "-g", "pixelWidth", "-g", "pixelHeight", str(img_path)],
                text=True,
                stderr=subprocess.DEVNULL,
            )
            w = h = None
            for line in out.splitlines():
                if "pixelWidth:" in line:
                    w = int(line.split(":", 1)[1].strip())
                elif "pixelHeight:" in line:
                    h = int(line.split(":", 1)[1].strip())
            return w, h
        except Exception:
            pass
    return None, None


def _rasterize_with_slk_pdf(pdf_path: Path, out_dir: Path, dpi: int) -> list[Path]:
    """The kit's library reader (slk.py digest uses it): every page, or nothing when one page cannot be drawn here."""
    tools = os.path.dirname(os.path.abspath(__file__))
    if tools not in sys.path:
        sys.path.insert(0, tools)
    import slk_pdf  # noqa: E402

    i = slk_pdf.info(str(pdf_path))
    if not i.get("ok") or not i.get("pages"):
        return []
    out_dir.mkdir(parents=True, exist_ok=True)
    pages = list(range(1, int(i["pages"]) + 1))
    outs = [str(out_dir / f"p{n:03d}.jpg") for n in pages]
    r = slk_pdf.render(str(pdf_path), pages, outs, long_side=max(800, int(11.7 * dpi)))
    if not r.get("ok"):
        raise RuntimeError(r.get("note") or "some pages could not become pictures")
    return [Path(f) for f in r["files"] if f]


def _rasterize_with_fitz(pdf_path: Path, out_dir: Path, dpi: int) -> list[Path]:
    import fitz  # type: ignore

    out_dir.mkdir(parents=True, exist_ok=True)
    pages: list[Path] = []
    doc = fitz.open(str(pdf_path))
    try:
        zoom = dpi / 72.0
        mat = fitz.Matrix(zoom, zoom)
        for idx, page in enumerate(doc, start=1):
            pix = page.get_pixmap(matrix=mat, alpha=False)
            out_file = out_dir / f"p{idx:03d}.jpg"
            pix.save(str(out_file), jpg_quality=88)
            pages.append(out_file)
    finally:
        doc.close()
    return pages


def _rasterize_with_pdftoppm(pdf_path: Path, out_dir: Path, dpi: int) -> list[Path]:
    pdftoppm = shutil.which("pdftoppm")
    if not pdftoppm:
        raise FileNotFoundError("pdftoppm not found")
    out_dir.mkdir(parents=True, exist_ok=True)
    prefix = out_dir / "p"
    subprocess.run(
        [pdftoppm, "-jpeg", "-r", str(dpi), str(pdf_path), str(prefix)],
        check=True,
        capture_output=True,
        text=True,
    )
    rendered = sorted(out_dir.glob("p-*.jpg"))
    normalized: list[Path] = []
    for idx, p in enumerate(rendered, start=1):
        target = out_dir / f"p{idx:03d}.jpg"
        if p != target:
            p.rename(target)
        normalized.append(target)
    return normalized


def _rasterize_with_swift_pdfkit(pdf_path: Path, out_dir: Path, dpi: int) -> list[Path]:
    swift = shutil.which("swift")
    if not swift or sys.platform != "darwin":
        raise FileNotFoundError("macOS swift not available")
    out_dir.mkdir(parents=True, exist_ok=True)
    scale = dpi / 72.0
    swift_code = r"""
import Foundation
import PDFKit
import AppKit

let args = CommandLine.arguments
let pdfURL = URL(fileURLWithPath: args[1])
let outDir = URL(fileURLWithPath: args[2])
let scale = CGFloat(Double(args[3]) ?? 2.0)

guard let doc = PDFDocument(url: pdfURL) else {
    fputs("Failed to open PDF\n", stderr)
    exit(1)
}
for i in 0..<doc.pageCount {
    guard let page = doc.page(at: i) else { continue }
    let bounds = page.bounds(for: .mediaBox)
    let width = max(1, Int(bounds.width * scale))
    let height = max(1, Int(bounds.height * scale))
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(
        data: nil, width: width, height: height,
        bitsPerComponent: 8, bytesPerRow: 0,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
    ) else { continue }
    ctx.setFillColor(NSColor.white.cgColor)
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
    ctx.scaleBy(x: scale, y: scale)
    page.draw(with: .mediaBox, to: ctx)
    guard let cgImage = ctx.makeImage() else { continue }
    let rep = NSBitmapImageRep(cgImage: cgImage)
    guard let data = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.88]) else { continue }
    let outFile = outDir.appendingPathComponent(String(format: "p%03d.jpg", i + 1))
    try data.write(to: outFile)
}
"""
    with tempfile.NamedTemporaryFile("w", suffix=".swift", delete=False) as tf:
        tf.write(swift_code)
        script_path = Path(tf.name)
    try:
        subprocess.run(
            [swift, str(script_path), str(pdf_path), str(out_dir), f"{scale:.4f}"],
            check=True,
            capture_output=True,
            text=True,
        )
    finally:
        script_path.unlink(missing_ok=True)
    return sorted(out_dir.glob("p*.jpg"))


def _rasterize_with_sips(pdf_path: Path, out_dir: Path) -> list[Path]:
    sips = shutil.which("sips")
    if not sips:
        raise FileNotFoundError("sips not found")
    out_dir.mkdir(parents=True, exist_ok=True)
    out_file = out_dir / "p001.jpg"
    subprocess.run(
        [sips, "-s", "format", "jpeg", str(pdf_path), "--out", str(out_file)],
        check=True,
        capture_output=True,
        text=True,
    )
    print(
        f"[warn] Used `sips` fallback for {pdf_path.name} (page 1 only). "
        "Install PyMuPDF (`pip install pymupdf`) or `poppler` (`pdftoppm`) for multi-page PDFs.",
        file=sys.stderr,
    )
    return [out_file] if out_file.is_file() else []


def rasterize_pdf(
    pdf_path: Path, out_dir: Path, dpi: int = 150, force: bool = False
) -> tuple[list[Path], str]:
    """Rasterize a PDF into JPEG pages, reusing cached pages unless force=True."""
    existing = sorted(out_dir.glob("p*.jpg")) if out_dir.is_dir() else []
    pdf_mtime = pdf_path.stat().st_mtime
    if existing and not force and all(p.stat().st_mtime >= pdf_mtime for p in existing):
        return existing, "cached"

    errors: list[str] = []
    for name, fn in (
        ("slk-pdf", lambda: _rasterize_with_slk_pdf(pdf_path, out_dir, dpi)),
        ("pymupdf", lambda: _rasterize_with_fitz(pdf_path, out_dir, dpi)),
        ("pdftoppm", lambda: _rasterize_with_pdftoppm(pdf_path, out_dir, dpi)),
        ("swift-pdfkit", lambda: _rasterize_with_swift_pdfkit(pdf_path, out_dir, dpi)),
        ("sips", lambda: _rasterize_with_sips(pdf_path, out_dir)),
    ):
        try:
            pages = fn()
            if pages:
                return pages, name
        except Exception as exc:
            errors.append(f"{name}: {exc}")

    raise RuntimeError(
        f"Could not rasterize {pdf_path.name}. Tried: " + "; ".join(errors)
    )


def _resolve_crop_source(subject_dir: Path, raw_src: str) -> Path:
    p = Path(raw_src)
    if p.is_file():
        return p.resolve()
    candidates = [
        subject_dir / raw_src,
        subject_dir / "sources" / raw_src,
        subject_dir / "sources" / "book" / raw_src,
        subject_dir / "sources" / "exams" / raw_src,
    ]
    for c in candidates:
        if c.is_file():
            return c.resolve()
    # Search rendered page folders by basename or subpath
    for folder in (subject_dir / "sources" / "book", subject_dir / "sources" / "exams"):
        if folder.is_dir():
            for match in folder.rglob(p.name):
                if match.is_file():
                    return match.resolve()
    raise FileNotFoundError(
        f"Crop source image not found: {raw_src} (searched inside {subject_dir / 'sources'})"
    )


def _resolve_crop_dest(subject_dir: Path, raw_out: str) -> Path:
    p = Path(raw_out)
    if p.is_absolute():
        return p
    if len(p.parts) == 1:
        return (subject_dir / "sources" / "crops" / p.name).resolve()
    return (subject_dir / p).resolve()


def _parse_box(box_str: str, img_w: int, img_h: int) -> tuple[int, int, int, int]:
    parts = [s.strip() for s in box_str.split(",")]
    if len(parts) != 4:
        raise ValueError(f"Crop box must be 'x,y,w,h' (got {box_str!r})")
    vals = [float(v) for v in parts]
    is_normalized = all(0.0 <= v <= 1.0 for v in vals) and any("." in s for s in parts)
    if is_normalized:
        x = int(round(vals[0] * img_w))
        y = int(round(vals[1] * img_h))
        w = int(round(vals[2] * img_w))
        h = int(round(vals[3] * img_h))
    else:
        x, y, w, h = (int(round(v)) for v in vals)

    x1 = max(0, min(img_w - 1, x))
    y1 = max(0, min(img_h - 1, y))
    x2 = max(x1 + 1, min(img_w, x1 + max(1, w)))
    y2 = max(y1 + 1, min(img_h, y1 + max(1, h)))
    return x1, y1, x2, y2


def crop_image(subject_dir: Path, src_arg: str, box_str: str, out_arg: str) -> Path:
    src = _resolve_crop_source(subject_dir, src_arg)
    dst = _resolve_crop_dest(subject_dir, out_arg)
    dst.parent.mkdir(parents=True, exist_ok=True)

    try:
        from PIL import Image  # type: ignore

        with Image.open(src) as im:
            x1, y1, x2, y2 = _parse_box(box_str, im.width, im.height)
            cropped = im.crop((x1, y1, x2, y2))
            if dst.suffix.lower() in {".jpg", ".jpeg"} and cropped.mode not in ("RGB", "L"):
                cropped = cropped.convert("RGB")
            save_kwargs: dict[str, Any] = {}
            if dst.suffix.lower() in {".jpg", ".jpeg"}:
                save_kwargs["quality"] = 90
            cropped.save(dst, **save_kwargs)
        return dst
    except ImportError:
        sips = shutil.which("sips")
        if not sips:
            raise RuntimeError(
                "Pillow is required for cropping (`pip install Pillow`)."
            )
        w, h = _get_image_size(src)
        if not w or not h:
            raise RuntimeError(f"Could not read image dimensions for {src}")
        x1, y1, x2, y2 = _parse_box(box_str, w, h)
        subprocess.run(
            [
                sips,
                "--cropOffset",
                str(y1),
                str(x1),
                "--cropToHeightWidth",
                str(y2 - y1),
                str(x2 - x1),
                str(src),
                "--out",
                str(dst),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        return dst


def _index_images(base_dir: Path, subject_dir: Path) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    if not base_dir.is_dir():
        return items
    for p in sorted(base_dir.rglob("*")):
        if not p.is_file() or p.name.startswith("."):
            continue
        if p.suffix.lower() not in IMAGE_EXTS:
            continue
        w, h = _get_image_size(p)
        rel = p.relative_to(subject_dir).as_posix()
        entry: dict[str, Any] = {
            "path": rel,
            "filename": p.name,
            "width": w,
            "height": h,
            "size_bytes": p.stat().st_size,
        }
        items.append(entry)
    return items


def ingest_subject(
    subject_dir: Path,
    dpi: int = 150,
    force: bool = False,
    crops: Optional[list[tuple[str, str, str]]] = None,
) -> dict[str, Any]:
    subject_dir = subject_dir.resolve()
    sources_dir = subject_dir / "sources"
    book_dir = sources_dir / "book"
    exams_dir = sources_dir / "exams"
    crops_dir = sources_dir / "crops"

    for d in (book_dir, exams_dir, crops_dir):
        d.mkdir(parents=True, exist_ok=True)

    pdf_records: list[dict[str, Any]] = []
    for bucket_name, folder in (("book", book_dir), ("exams", exams_dir)):
        for pdf_file in sorted(folder.glob("*.pdf")):
            pages_dir = folder / "pages" / pdf_file.stem
            pages, backend = rasterize_pdf(pdf_file, pages_dir, dpi=dpi, force=force)
            pdf_records.append(
                {
                    "bucket": bucket_name,
                    "path": pdf_file.relative_to(subject_dir).as_posix(),
                    "filename": pdf_file.name,
                    "pages_dir": pages_dir.relative_to(subject_dir).as_posix(),
                    "page_count": len(pages),
                    "backend": backend,
                    "dpi": dpi,
                }
            )

    cropped_outputs: list[str] = []
    for src_arg, box_str, out_arg in crops or []:
        out_path = crop_image(subject_dir, src_arg, box_str, out_arg)
        try:
            rel_out = out_path.relative_to(subject_dir).as_posix()
        except ValueError:
            rel_out = str(out_path)
        cropped_outputs.append(rel_out)
        print(f"[crop] Saved {rel_out}")

    book_images = _index_images(book_dir, subject_dir)
    exam_images = _index_images(exams_dir, subject_dir)
    crop_images = _index_images(crops_dir, subject_dir)

    manifest: dict[str, Any] = {
        "schema_version": 1,
        "subject": subject_dir.name,
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "pdfs": pdf_records,
        "counts": {
            "pdfs": len(pdf_records),
            "book_images": len(book_images),
            "exam_images": len(exam_images),
            "crops": len(crop_images),
        },
        "book": book_images,
        "exams": exam_images,
        "crops": crop_images,
    }

    manifest_path = sources_dir / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"[ingest] {subject_dir.name}: {len(pdf_records)} PDFs, "
        f"{len(book_images)} book images, {len(exam_images)} exam images, "
        f"{len(crop_images)} crops -> {manifest_path.relative_to(subject_dir).as_posix()}"
    )
    return manifest


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Rasterize PDFs, crop textbook figures, and write sources/manifest.json."
    )
    parser.add_argument("subject_dir", help="Path to subject folder (e.g. subjects/history)")
    parser.add_argument(
        "--crop",
        nargs=3,
        action="append",
        metavar=("PAGE_IMG", "X,Y,W,H", "OUT_IMG"),
        help="Crop a figure from PAGE_IMG using pixel or 0..1 normalized X,Y,W,H into sources/crops/OUT_IMG.",
    )
    parser.add_argument("--dpi", type=int, default=150, help="PDF rasterization DPI (default: 150)")
    parser.add_argument("--force", action="store_true", help="Re-rasterize PDFs even if cached pages exist")

    args = parser.parse_args(argv)
    subject_dir = Path(args.subject_dir)
    if not subject_dir.exists():
        print(f"[error] Subject directory does not exist: {subject_dir}", file=sys.stderr)
        return 1

    try:
        crops = [tuple(c) for c in args.crop] if args.crop else None
        ingest_subject(subject_dir, dpi=args.dpi, force=args.force, crops=crops)
        return 0
    except Exception as exc:
        print(f"[error] {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
