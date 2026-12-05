"""
Haatloom Product Image Optimizer & WebP Converter
Converts JPG, PNG, BMP, TIFF, GIF, or WebP images into web-optimized WebP files
with automatic EXIF orientation correction, smart resizing, and batch processing.

Convert a single garment photo:
    python convert_to_webp.py panjabi-01.jpg

Batch convert a whole folder of raw supplier photos into a clean optimized/ folder:
    python convert_to_webp.py ./raw_photos -o ./optimized -r

Convert logos or transparent PNG graphics losslessly:
   python convert_to_webp.py haatloom-logo.png --lossless

Make thumbnails (e.g., 600px max width/height, quality 78):
    python convert_to_webp.py ./raw_photos -o ./thumbs --max-size 600 -q 78
"""

from __future__ import annotations

import argparse
import sys
from concurrent.futures import ProcessPoolExecutor, as_completed
from dataclasses import dataclass
from pathlib import Path
from PIL import Image, ImageOps, UnidentifiedImageError

SUPPORTED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".tiff", ".tif", ".webp"}


@dataclass
class ConversionResult:
    source: Path
    destination: Path | None
    original_bytes: int
    new_bytes: int
    skipped: bool = False
    error: str | None = None

    @property
    def saved_percent(self) -> float:
        if self.original_bytes == 0 or self.new_bytes == 0:
            return 0.0
        return ((self.original_bytes - self.new_bytes) / self.original_bytes) * 100


def format_bytes(size: int) -> str:
    for unit in ("B", "KB", "MB", "GB"):
        if size < 1024:
            return f"{size:.1f} {unit}"
        size /= 1024
    return f"{size:.1f} TB"


def convert_single_image(
    src_path: Path,
    dst_path: Path,
    quality: int = 82,
    max_width: int = 1600,
    max_height: int = 1600,
    lossless: bool = False,
    overwrite: bool = False,
) -> ConversionResult:
    original_size = src_path.stat().st_size

    if dst_path.exists() and not overwrite and src_path.resolve() != dst_path.resolve():
        return ConversionResult(
            source=src_path,
            destination=dst_path,
            original_bytes=original_size,
            new_bytes=dst_path.stat().st_size,
            skipped=True,
        )

    try:
        with Image.open(src_path) as img:
            # 1. Fix sideways/upside-down smartphone camera EXIF orientation
            img = ImageOps.exif_transpose(img)

            # 2. Preserve transparency if present; otherwise normalize to RGB
            if img.mode in ("RGBA", "LA") or (
                img.mode == "P" and "transparency" in img.info
            ):
                img = img.convert("RGBA")
            elif img.mode != "RGB":
                img = img.convert("RGB")

            # 3. Downscale oversized photos while maintaining aspect ratio (never upscales)
            if max_width > 0 and max_height > 0:
                img.thumbnail((max_width, max_height), Image.Resampling.LANCZOS)

            # 4. Ensure output directory exists
            dst_path.parent.mkdir(parents=True, exist_ok=True)

            # 5. Save as WebP (method=6 gives maximum compression efficiency)
            save_kwargs = {
                "format": "WEBP",
                "quality": quality,
                "method": 6,
                "lossless": lossless,
            }
            if img.mode == "RGBA":
                save_kwargs["alpha_quality"] = 90

            # Preserve ICC color profile if available so garment colors stay accurate
            icc_profile = img.info.get("icc_profile")
            if icc_profile:
                save_kwargs["icc_profile"] = icc_profile

            img.save(dst_path, **save_kwargs)

        new_size = dst_path.stat().st_size
        return ConversionResult(
            source=src_path,
            destination=dst_path,
            original_bytes=original_size,
            new_bytes=new_size,
        )

    except UnidentifiedImageError:
        return ConversionResult(
            source=src_path,
            destination=None,
            original_bytes=original_size,
            new_bytes=0,
            error="Unrecognized or corrupted image file",
        )
    except Exception as exc:
        return ConversionResult(
            source=src_path,
            destination=None,
            original_bytes=original_size,
            new_bytes=0,
            error=str(exc),
        )


def collect_tasks(
    input_path: Path,
    output_dir: Path | None,
    recursive: bool,
) -> list[tuple[Path, Path]]:
    tasks: list[tuple[Path, Path]] = []

    if input_path.is_file():
        if input_path.suffix.lower() not in SUPPORTED_EXTENSIONS:
            raise ValueError(f"Unsupported file format: {input_path.suffix}")
        target_dir = output_dir if output_dir else input_path.parent
        dst = target_dir / f"{input_path.stem}.webp"
        tasks.append((input_path, dst))
        return tasks

    if input_path.is_dir():
        pattern = "**/*" if recursive else "*"
        for item in sorted(input_path.glob(pattern)):
            if item.is_file() and item.suffix.lower() in SUPPORTED_EXTENSIONS:
                if output_dir:
                    rel_parent = item.parent.relative_to(input_path)
                    dst = output_dir / rel_parent / f"{item.stem}.webp"
                else:
                    dst = item.with_suffix(".webp")
                tasks.append((item, dst))
        return tasks

    raise FileNotFoundError(f"Input path does not exist: {input_path}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Convert and optimize product images to WebP for Haatloom."
    )
    parser.add_argument(
        "input",
        type=Path,
        help="Path to an image file or a folder containing images",
    )
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=None,
        help="Output directory (defaults to saving next to original files)",
    )
    parser.add_argument(
        "-q",
        "--quality",
        type=int,
        default=82,
        help="WebP quality 1-100 (default: 82 — ideal for clothing detail & small size)",
    )
    parser.add_argument(
        "--max-size",
        type=int,
        default=1600,
        help="Max width/height in pixels; 0 disables resizing (default: 1600)",
    )
    parser.add_argument(
        "--lossless",
        action="store_true",
        help="Use lossless WebP compression (best for logos/graphics)",
    )
    parser.add_argument(
        "-r",
        "--recursive",
        action="store_true",
        help="Include subfolders when input is a directory",
    )
    parser.add_argument(
        "-f",
        "--force",
        action="store_true",
        help="Overwrite existing .webp files",
    )
    parser.add_argument(
        "--delete-originals",
        action="store_true",
        help="Delete source files after successful conversion (use with care)",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()

    if not (1 <= args.quality <= 100):
        print("Error: --quality must be between 1 and 100.", file=sys.stderr)
        sys.exit(1)

    try:
        tasks = collect_tasks(args.input, args.output, args.recursive)
    except (ValueError, FileNotFoundError) as err:
        print(f"Error: {err}", file=sys.stderr)
        sys.exit(1)

    if not tasks:
        print("No supported images found.")
        return

    print(f"Processing {len(tasks)} image(s) -> WebP (quality={args.quality}, max={args.max_size}px)...\n")

    total_orig = 0
    total_new = 0
    converted_count = 0
    skipped_count = 0
    error_count = 0

    with ProcessPoolExecutor() as executor:
        future_map = {
            executor.submit(
                convert_single_image,
                src,
                dst,
                args.quality,
                args.max_size,
                args.max_size,
                args.lossless,
                args.force,
            ): (src, dst)
            for src, dst in tasks
        }

        for future in as_completed(future_map):
            res = future.result()

            if res.error:
                error_count += 1
                print(f"[ERROR]   {res.source.name}: {res.error}")
            elif res.skipped:
                skipped_count += 1
                print(f"[SKIPPED] {res.source.name} (already exists)")
            else:
                converted_count += 1
                total_orig += res.original_bytes
                total_new += res.new_bytes
                print(
                    f"[OK]      {res.source.name} -> {res.destination.name} "
                    f"({format_bytes(res.original_bytes)} -> {format_bytes(res.new_bytes)}, "
                    f"-{res.saved_percent:.1f}%)"
                )

                if (
                    args.delete_originals
                    and res.destination
                    and res.source.resolve() != res.destination.resolve()
                ):
                    res.source.unlink(missing_ok=True)

    print("\n" + "-" * 55)
    print(f"Converted: {converted_count} | Skipped: {skipped_count} | Errors: {error_count}")
    if total_orig > 0:
        total_saved = ((total_orig - total_new) / total_orig) * 100
        print(
            f"Total Size: {format_bytes(total_orig)} -> {format_bytes(total_new)} "
            f"(Saved {format_bytes(total_orig - total_new)} / {total_saved:.1f}%)"
        )


if __name__ == "__main__":
    main()

