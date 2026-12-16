import json, urllib.request, numpy as np, rasterio, time
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds
TOKEN = json.load(urllib.request.urlopen("https://planetarycomputer.microsoft.com/api/sas/v1/token/sentinel-2-l2a", timeout=60))["token"]
it = {i["id"]: i for i in json.load(open("items.json"))}["S2B_MSIL2A_20260218T081909_R121_T36SXA_20260218T121735"]
BBOX = [34.565, 31.93, 35.031, 32.25]   # union of the 16:9 hero, the 9:16 hero and the city crop
out = {}
t0 = time.time()
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MULTIRANGE="YES", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif"):
    for b in ("B04", "B03", "B02", "B08"):
        with rasterio.open(it["assets"][b]["href"] + "?" + TOKEN) as src:
            l, bo, r, t = transform_bounds("EPSG:4326", src.crs, *BBOX)
            win = from_bounds(l, bo, r, t, src.transform).round_offsets().round_lengths()
            out[b] = src.read(1, window=win)
            meta = {"crs": str(src.crs), "transform": list(src.window_transform(win))[:6], "shape": out[b].shape}
        print(b, out[b].shape, round(time.time() - t0, 1), "s")
np.savez_compressed("feb_raw.npz", **out)
json.dump({"bbox": BBOX, **meta, "item": it["id"], "date": it["properties"]["datetime"]}, open("feb_meta.json", "w"))
