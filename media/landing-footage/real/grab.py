# Read only a window of a Sentinel-2 L2A scene (COG range reads), grade it to RGB.
import json, sys, urllib.request, numpy as np, rasterio
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds
from rasterio.enums import Resampling
from PIL import Image

TOKEN = json.load(urllib.request.urlopen("https://planetarycomputer.microsoft.com/api/sas/v1/token/sentinel-2-l2a", timeout=60))["token"]
ITEMS = {it["id"]: it for it in json.load(open("items.json"))}

def read(item_id, bbox_ll, width=None, scale=1):
    it = ITEMS[item_id]
    bands = []
    for b in ("B04", "B03", "B02"):
        href = it["assets"][b]["href"] + "?" + TOKEN
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MULTIRANGE="YES", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES"):
            with rasterio.open(href) as src:
                l, bo, r, t = transform_bounds("EPSG:4326", src.crs, *bbox_ll)
                win = from_bounds(l, bo, r, t, src.transform)
                h = int(round(win.height / scale)); w = int(round(win.width / scale))
                bands.append(src.read(1, window=win, out_shape=(h, w), resampling=Resampling.average).astype(np.float32))
    return np.stack(bands, -1) / 10000.0  # reflectance (L2A offset handled below)

def grade(rgb, exposure=3.2, gamma=0.82, sat=0.88, cool=(0.98, 1.0, 1.04), lift=0.0):
    # processing baseline 04.00+: L2A has a +1000 offset (BOA_ADD_OFFSET = -1000)
    x = np.clip(rgb - 0.1, 0, None)
    x = x * exposure * np.array(cool, np.float32)
    x = 1 - np.exp(-x * 1.25)            # soft shoulder: highlights roll off instead of clipping
    x = np.clip(x, 0, 1) ** gamma
    lum = (x * [0.2126, 0.7152, 0.0722]).sum(-1, keepdims=True)
    x = lum + (x - lum) * sat
    x = lift + x * (1 - lift)
    return (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)

if __name__ == "__main__":
    bbox = [34.565, 31.98, 35.031, 32.20]
    for iid in sys.argv[1:]:
        rgb = read(iid, bbox, scale=8)
        Image.fromarray(grade(rgb)).save(f"prev_{iid[11:19]}.jpg", quality=88)
        print(iid[11:19], rgb.shape, float(np.median(rgb)))
