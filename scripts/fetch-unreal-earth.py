"""Pinned NASA Earth/MODIS, GEOS-5 clouds, Black Marble, and LROC color assets."""
import argparse, hashlib, io, urllib.request
from pathlib import Path
from PIL import Image
sources = {
    "earth": ("https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography/march/world.topo.200403.3x5400x2700.jpg", "d6f81ea670bba835352e367f99d56c9c1f5587d5dc169beb63efcfb86ecf7ad0"),
    "clouds": ("https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a003800/a003837/clouds-0350_print.jpg", "704564a46b116702eab4fa2dbd0db5f2a4aca843cd406d18a351fbe0dedcc06f"),
    "night": ("https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144897/BlackMarble_2016_01deg_gray.jpg", "4d2158f59123dadf0696a1cf8909c45018a1de8d0daab40da04122a5aa7f27c6"),
    "moon": ("https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720/lroc_color_16bit_srgb_4k.tif", "9731fa8af425b6c2f88f277ecca82bf8c603f3743894f64ed7b25c5bfefa22ff"),
}
p=argparse.ArgumentParser()
p.add_argument("--source",type=Path)
for name in ("cloud","night","moon"):p.add_argument(f"--{name}-source",type=Path)
args=p.parse_args()
def source(name,path):
    url,expected=sources[name]
    data=path.read_bytes() if path else urllib.request.urlopen(url,timeout=150).read()
    if hashlib.sha256(data).hexdigest()!=expected:raise SystemExit(f"Unexpected NASA {name} source checksum")
    return Image.open(io.BytesIO(data))
dst=Path(__file__).resolve().parents[1]/"unreal/Generated/textures"
size=(4096,2048)
with source("earth",args.source) as im:
    assert im.size==(5400,2700)
    im.convert("RGBA").resize(size,Image.Resampling.LANCZOS).save(dst/"earth.png")
with source("clouds",args.cloud_source) as im:
    gray=im.convert("L").resize(size,Image.Resampling.LANCZOS)
    white=Image.new("RGBA",size,(255,255,255,255))
    white.putalpha(gray);white.save(dst/"clouds.png")
with source("night",args.night_source) as im:
    gray=im.convert("L").resize(size,Image.Resampling.LANCZOS)
    Image.merge("RGBA",(gray,gray.point(lambda x:round(x*.86)),gray.point(lambda x:round(x*.58)),Image.new("L",size,255))).save(dst/"lights.png")
with source("moon",args.moon_source) as im:
    im.convert("RGBA").resize(size,Image.Resampling.LANCZOS).save(dst/"moon.png")
print("Pinned NASA Blue Marble, GEOS-5 clouds, Black Marble and LROC textures installed")
