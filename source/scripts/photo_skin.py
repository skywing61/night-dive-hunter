# 把一張開放授權的生物照片做成「表皮」：去背後的貼圖，加上身體輪廓的剖面資料。
# 立體的身體、腳、觸角、鰭都在 src/creatures.js 依物種身形做出來，照片只負責表面花紋（由上或由側面投影上去）。
# 用法：python3 -I scripts/photo_skin.py <照片> <遮罩.png> <輸出.js> <top|side> <授權說明> [選項]
#   top：由上往下拍（蝦蟹、海參），頭朝上；side：側面照（魚、螺），頭朝左
#   --align 1   先把身體長軸轉正（照片裡斜放時）
#   --rot 90|180|270、--flip 1   轉向、左右翻轉
#   --close 0.04 用這個大小的圓形核把破碎的鰭補起來（佔照片長邊的比例）
#   --fill 1    補滿遮罩輪廓裡的破洞
#   --wb 1      水下照片偏藍時做白平衡並調亮
#   --open 0.06 去掉腳、觸角、鰭用的圓形核大小（佔身長的比例），剩下的當身體輪廓
#   --pad 0.06  貼圖範圍在身體外框之外多留的邊（佔身長的比例）；side 一律包含整隻（含鰭）
#   --size 1536 貼圖長邊的像素
# 輸出 export default {tex, view, aspect, prof, color}
#   aspect：貼圖寬 / 高
#   prof：沿身長 64 段的身體剖面。top：每段 [中心 u, 半寬 u]（u 以貼圖寬為 1）；side：每段 [上緣 v, 下緣 v]（v 以貼圖高為 1）
#   範圍 t0、t1：身體頭尾在貼圖裡的位置（top 是 v，side 是 u）
#   color：照片裡身體以外（腳、鰭等）的平均顏色，給沒有照片的部位用
import base64, io, json, sys
import numpy as np, cv2
from PIL import Image

a = sys.argv[1:]; src, msk, out, view, credit = a[:5]
opt = {a[i]: a[i + 1] for i in range(5, len(a) - 1, 2)}
img = cv2.imread(src, cv2.IMREAD_COLOR); m = (cv2.imread(msk, cv2.IMREAD_GRAYSCALE) > 127).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
if n > 1: m = (lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
if '--close' in opt:   # 把破碎的鰭補起來
    L_ = max(m.shape); r_ = max(1, int(L_ * float(opt['--close']) / 2)); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r_ + 1, 2 * r_ + 1)))
if opt.get('--fill') == '1':   # 補滿輪廓裡的破洞（去背誤刪的部分）
    cs_, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(m, cs_, -1, 1, -1)
def body_of(m, frac):
    L = max(m.shape) if not m.any() else max(np.ptp(np.nonzero(m)[0]), np.ptp(np.nonzero(m)[1])); r = max(1, int(L * frac / 2))
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)); b = cv2.morphologyEx(m, cv2.MORPH_OPEN, k)
    n, lab, st, _ = cv2.connectedComponentsWithStats(b)
    return (lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])).astype(np.uint8) if n > 1 else b
fr = float(opt.get('--open', .06))
if opt.get('--align') == '1':
    ys, xs = np.nonzero(body_of(m, fr)); c = np.cov(np.vstack([xs, ys])); ev, vec = np.linalg.eigh(c); vx, vy = vec[:, 1]
    ang = np.degrees(np.arctan2(vy, vx)); ang = ang - 90 if view == 'top' else ang; ang = (ang + 90) % 180 - 90
    h_, w_ = m.shape; R = cv2.getRotationMatrix2D((w_ / 2, h_ / 2), ang, 1); cs, sn = abs(R[0, 0]), abs(R[0, 1]); nw, nh = int(h_ * sn + w_ * cs), int(h_ * cs + w_ * sn)
    R[0, 2] += nw / 2 - w_ / 2; R[1, 2] += nh / 2 - h_ / 2
    img = cv2.warpAffine(img, R, (nw, nh), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); m = cv2.warpAffine(m, R, (nw, nh), flags=cv2.INTER_NEAREST)
if '--rot' in opt:
    k = {'90': cv2.ROTATE_90_CLOCKWISE, '180': cv2.ROTATE_180, '270': cv2.ROTATE_90_COUNTERCLOCKWISE}[opt['--rot']]; img, m = cv2.rotate(img, k), cv2.rotate(m, k)
if opt.get('--flip') == '1': img, m = img[:, ::-1].copy(), m[:, ::-1].copy()
if opt.get('--wb') == '1':
    f = img.astype(np.float32); mu = f[m > 0].mean(0); f = f * (125 / mu) * np.array([.85, 1., 1.12], np.float32); img = np.clip(f, 0, 255).astype(np.uint8)
b = body_of(m, fr)
cv2.imwrite(out.replace('.js', '.body.png'), np.dstack([b * 255, m * 255, m * 0]))   # 檢查用：紅 = 身體、綠 = 整隻
ys, xs = np.nonzero(b); L = (np.ptp(ys) if view == "top" else np.ptp(xs)) + 1; pad = int(L * float(opt.get('--pad', .06)))
if view == 'side': ys, xs = np.nonzero(m); pad = 6
x0, x1, y0, y1 = max(0, xs.min() - pad), min(m.shape[1], xs.max() + 1 + pad), max(0, ys.min() - pad), min(m.shape[0], ys.max() + 1 + pad)
img, m, b = img[y0:y1, x0:x1], m[y0:y1, x0:x1], b[y0:y1, x0:x1]; H, W = m.shape
S = int(opt.get('--size', 1536)) / max(H, W); tw, th = round(W * S), round(H * S)
alpha = cv2.GaussianBlur(cv2.resize(m * 255, (tw, th), interpolation=cv2.INTER_LINEAR), (3, 3), 0)
# 透明處填上鄰近的顏色，免得貼圖邊緣滲進背景色
rgb = cv2.resize(img, (tw, th), interpolation=cv2.INTER_AREA); hole = (alpha < 128).astype(np.uint8)
rgb = cv2.inpaint(rgb, hole, 5, cv2.INPAINT_TELEA) if hole.any() and hole.mean() < .97 else rgb
rgba = np.dstack([cv2.cvtColor(rgb, cv2.COLOR_BGR2RGB), alpha]); buf = io.BytesIO(); Image.fromarray(rgba).save(buf, 'WEBP', quality=86, method=6)
# 身體剖面
N = 64; prof = []
if view == 'top':
    rows = np.nonzero(b.any(1))[0]; t0, t1 = rows.min() / H, (rows.max() + 1) / H
    for i in range(N + 1):
        y = int(rows.min() + (rows.max() - rows.min()) * i / N); xs_ = np.nonzero(b[y])[0]
        prof.append([round((xs_.min() + xs_.max() + 1) / 2 / W, 4), round((xs_.max() + 1 - xs_.min()) / 2 / W, 4)] if len(xs_) else [.5, 0])
else:
    cols = np.nonzero(b.any(0))[0]; t0, t1 = cols.min() / W, (cols.max() + 1) / W
    for i in range(N + 1):
        x = int(cols.min() + (cols.max() - cols.min()) * i / N); ys_ = np.nonzero(b[:, x])[0]
        prof.append([round(ys_.min() / H, 4), round((ys_.max() + 1) / H, 4)] if len(ys_) else [.5, .5])
rest = (m > 0) & (b == 0); px = img[rest] if rest.sum() > 50 else img[m > 0]; c = px.mean(0)[::-1] / 255
js = f"""// 由 scripts/photo_skin.py 從照片產生，請勿手改
//! {credit}
export default {{view: '{view}', aspect: {W / H:.4f}, t0: {t0:.4f}, t1: {t1:.4f}, color: {json.dumps([round(float(x), 3) for x in c])}, prof: {json.dumps(prof, separators=(',', ':'))}, tex: 'data:image/webp;base64,{base64.b64encode(buf.getvalue()).decode()}'}};
"""
open(out, 'w').write(js); print(out, f'{tw}x{th}', buf.tell() // 1024, 'KB', 'aspect', round(W / H, 3), 't', round(t0, 3), round(t1, 3))
