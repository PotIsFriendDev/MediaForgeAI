#!/usr/bin/env python3
"""
EasyOCR text recognition on video frames.

Extracts frames at a given sample rate, runs EasyOCR on each,
and outputs structured JSON to stdout.

Usage:
    python ocr.py <video_path> [--sample-rate 1] [--lang en,ch_sim]

Output JSON schema:
    { "frames": [{"t": 0.0, "texts": [{"text": "hello", "conf": 0.95, "bbox": [[x1,y1],[x2,y2],[x3,y3],[x4,y4]]}]}] }
"""

import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import List, Optional


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("video_path", help="Path to the input video file")
    p.add_argument("--sample-rate", type=float, default=1.0, help="Frames per second to sample (default: 1)")
    p.add_argument("--lang", default="en", help="Comma-separated language codes (default: en). For Chinese: ch_sim,ch_tra")
    return p.parse_args(argv)


def extract_frames(video_path: str, sample_rate: float) -> list[tuple[float, str]]:
    """Extract frames as JPEG images using ffmpeg. Returns list of (timestamp_sec, filepath)."""
    tmp = tempfile.mkdtemp(prefix="vision_ocr_")
    pattern = os.path.join(tmp, "frame_%08d.jpg")
    rate_str = str(sample_rate)
    cmd = [
        "ffmpeg", "-y",
        "-i", video_path,
        "-vsync", "vfr",
        "-r", rate_str,
        "-qscale:v", "2",
        pattern,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    if result.returncode != 0:
        _cleanup(tmp)
        raise RuntimeError(f"ffmpeg frame extraction failed:\n{result.stderr}")

    frames: list[tuple[float, str]] = []
    for fname in sorted(os.listdir(tmp)):
        if not fname.endswith(".jpg"):
            continue
        try:
            idx = int(fname.replace("frame_", "").replace(".jpg", ""))
        except ValueError:
            continue
        timestamp = (idx - 1) / sample_rate
        frames.append((timestamp, os.path.join(tmp, fname)))

    if not frames:
        _cleanup(tmp)
        raise RuntimeError(f"No frames extracted from {video_path}")
    return frames


def _cleanup(tmpdir: str) -> None:
    import shutil
    try:
        shutil.rmtree(tmpdir, ignore_errors=True)
    except Exception:
        pass


def run_ocr(video_path: str, sample_rate: float, lang_list: list[str]) -> dict:
    """Run EasyOCR on extracted frames and return structured result."""
    try:
        import easyocr
    except ImportError:
        msg = "easyocr not installed. Run: pip install easyocr"
        print(json.dumps({"error": msg}), file=sys.stderr)
        sys.exit(1)

    reader = easyocr.Reader(lang_list, gpu=True)
    frames = extract_frames(video_path, sample_rate)

    tmpdir: str | None = str(Path(frames[0][1]).parent) if frames else None

    results_list: list[dict] = []
    for timestamp, fpath in frames:
        texts: list[dict] = []
        try:
            raw = reader.readtext(fpath)
            for bbox, text, conf in raw:
                texts.append({
                    "text": text,
                    "conf": round(float(conf), 4),
                    "bbox": [[round(float(v), 1) for v in pt] for pt in bbox],
                })
        except Exception as e:
            texts.append({"error": str(e)})

        results_list.append({
            "t": round(timestamp, 3),
            "texts": texts,
        })

    if tmpdir:
        _cleanup(tmpdir)

    return {"frames": results_list}


def main(argv: Optional[List[str]] = None) -> None:
    args = parse_args(argv)
    langs = [s.strip() for s in args.lang.split(",") if s.strip()]
    if not langs:
        langs = ["en"]
    result = run_ocr(args.video_path, args.sample_rate, langs)
    json.dump(result, sys.stdout, indent=2)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
