"""Pinned NASA Blue Marble photographic color atlas. NASA Earth Observatory/MODIS."""
import argparse
import hashlib
import io
import urllib.request
from pathlib import Path
from PIL import Image
URL = "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography/march/world.topo.200403.3x5400x2700.jpg"
SHA256 = "d6f81ea670bba835352e367f99d56c9c1f5587d5dc169beb63efcfb86ecf7ad0"
p = argparse.ArgumentParser()
p.add_argument("--source", type=Path, help="Previously downloaded, unchanged NASA JPEG")
args = p.parse_args()
data = args.source.read_bytes() if args.source else urllib.request.urlopen(URL, timeout=90).read()
if hashlib.sha256(data).hexdigest() != SHA256:
    raise SystemExit("Unexpected NASA source checksum")
dst = Path(__file__).resolve().parents[1] / "unreal/Generated/textures"
with Image.open(io.BytesIO(data)) as im:
    assert im.size == (5400, 2700)
    im.convert("RGBA").resize((4096, 2048), Image.Resampling.LANCZOS).save(dst / "earth.png")
# Procedural city lights would not align with the photographic map. Disable
# until a co-registered nighttime atlas is installed.
Image.new("RGBA", (4096, 2048), (0, 0, 0, 255)).save(dst / "lights.png")
print("NASA Blue Marble atlas installed; nighttime atlas pending")
