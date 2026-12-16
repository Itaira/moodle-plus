import json, numpy as np
from PIL import Image, ImageFilter
from rasterio.transform import Affine
from rasterio.warp import transform as warp
d = np.load("feb_raw.npz"); meta = json.load(open("feb_meta.json"))
T = Affine(*meta["transform"]); crs = meta["crs"]
refl = {b: np.clip(d[b].astype(np.float32) - 1000, 0, None) / 10000 for b in d.files}   # L2A baseline ≥ 04.00 offset
R, G, B, N = refl["B04"], refl["B03"], refl["B02"], refl["B08"]

def _box(a, k, axis):
    if k < 1: return a
    pad = [(0, 0)] * a.ndim; pad[axis] = (k, k)
    c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis, dtype=np.float64)
    hi = np.take(c, np.arange(2 * k, c.shape[axis]), axis=axis)
    lo = np.take(c, np.arange(0, c.shape[axis] - 2 * k), axis=axis)
    lo = np.concatenate([np.zeros_like(np.take(c, [0], axis=axis)), lo], axis=axis)[tuple(slice(0, n) for n in hi.shape)] if False else lo
    return ((hi - lo) / (2 * k)).astype(np.float32)
def blur(a, r):
    k = max(1, int(round(r)))
    for _ in range(3):
        a = _box(_box(a, k, 0), k, 1)
    return a

# --- water: the sea is everything west of the first real land in each row (land is bright in near-infrared;
# sediment plumes fooled a water index, so it is not used). Inland water stays as photographed.
landpx = N > 0.11
run = np.ones(6, np.float32)
m = np.zeros_like(N)
for r in range(N.shape[0]):
    hits = np.flatnonzero(np.convolve(landpx[r].astype(np.float32), run, mode="valid") >= 6)
    c = hits[0] if hits.size else N.shape[1]
    m[r, :c] = 1
m = np.clip(blur(m, 1.2), 0, 1)

# --- land: light, airy, slightly cool
def land_grade(x, exposure=3.5, gamma=0.86, sat=0.82, cool=(0.965, 1.0, 1.05), lift=0.025):
    x = x * exposure * np.array(cool, np.float32)
    x = 1 - np.exp(-x * 1.3)
    x = np.clip(x, 0, 1) ** gamma
    lum = (x * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1, keepdims=True)
    x = lum + (x - lum) * sat
    return lift + x * (1 - lift)
land = land_grade(np.stack([R, G, B], -1))

# --- water: deep Mediterranean blue → turquoise where the real water is shallow / carries sediment; real texture kept
wm = m > 0.6
# Open sea: a calm deep-blue gradient (the real plumes and a sensor seam made it blotchy). Turquoise only along the real
# shore: by distance from the coastline, plus the real shallow detail within ~1.5 km of it. Fine texture kept.
near = np.clip(1 - blur(m, 10), 0, 1)                       # ~0.5 at the coastline, 0 a few hundred metres out
near_band = np.clip(1 - blur(m, 50), 0, 1) ** 0.6          # wider shore zone for the data-driven shallows
g_mid, g_hi = np.percentile(G[wm], 70), np.percentile(G[wm], 99.9)
s_data = np.clip((blur(G, 2) - g_mid) / (g_hi - g_mid), 0, 1) * np.clip(near_band * 2.2, 0, 1)
s = np.clip(np.maximum(np.clip(near * 2.4, 0, 1) ** 1.4, s_data * 0.8), 0, 1)
deep = np.array([30, 80, 146], np.float32) / 255
shallow = np.array([72, 164, 180], np.float32) / 255
water = deep + (shallow - deep) * s[..., None]
far = blur(m, 120)                                            # 1 in open water far from land
water = water * (1.03 - 0.10 * far)[..., None]                # a touch lighter toward the shore, deeper offshore
Gl = blur(np.where(m > 0.5, G, np.median(G[m > 0.5])), 30)
gl = (Gl - np.median(Gl[m > 0.5])) / (np.std(Gl[m > 0.5]) + 1e-6)
water = water * (1 + 0.04 * np.clip(gl, -2, 2))[..., None]   # the real plumes, as a faint shading only
lum = 0.3 * R + 0.5 * G + 0.2 * B
tex = (lum - blur(lum, 2)) / (np.std((lum - blur(lum, 2))[wm]) + 1e-6)
water = water * (1 + 0.025 * np.clip(tex, -2.5, 2.5))[..., None]
day = land * (1 - m[..., None]) + water * m[..., None]
day = np.clip(day, 0, 1)

# --- interim dark version (no lights: a deep navy grade of the same real picture, until the night edit exists)
lumd = (day * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1, keepdims=True)
dark = (lumd ** 1.7) * 0.42 * np.array([0.78, 0.84, 1.18], np.float32) + np.array([11, 12, 20], np.float32) / 255
dark = dark * (1 - m[..., None]) + (np.array([9, 12, 26], np.float32) / 255 + water * 0.10) * m[..., None]
dark = np.clip(dark, 0, 1)

def px(lon, lat):
    x, y = warp("EPSG:4326", crs, [lon], [lat]); col, row = ~T * (x[0], y[0]); return col, row

def crop(img, cx, cy, w, h):
    H, W = img.shape[:2]
    x0 = int(round(min(max(cx - w / 2, 0), W - w))); y0 = int(round(min(max(cy - h / 2, 0), H - h)))
    return img[y0:y0 + h, x0:x0 + w]

out = {}
# 16:9 hero: coast ~42% from the left at Tel Aviv, TAU above the middle
c_lon, c_row = px(34.77, 32.09)
W16 = 4400; H16 = round(W16 * 9 / 16)
cx = c_lon - 0.42 * W16 + W16 / 2
_, ty = px(34.8044, 32.1133)
cy = ty + 0.08 * H16
out["hero"] = (cx, cy, W16, H16)
# 9:16 phone hero: coast ~36% from the left
W9 = 2000; H9 = round(W9 * 16 / 9)
out["tall"] = (c_lon - 0.36 * W9 + W9 / 2, c_row, W9, H9)
# the dive's city: centred on TAU, 16:9, 16 km wide
tx, ty = px(34.8044, 32.1133)
out["city"] = (tx + 272, ty + 30, 1600, 900)   # TAU at 33% / 46.7% of the frame: the ring is centred on it
json.dump({k: [float(v) for v in vals] for k, vals in out.items()}, open("crops.json", "w"))
import os; os.makedirs("out", exist_ok=True)
for name, (cx, cy, w, h) in out.items():
    for tag, img in (("day", day), ("dark", dark)):
        a = crop(img, cx, cy, w, h)
        Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(f"out/{name}-{tag}.png")
        print(name, tag, a.shape)
