# 用一張開放授權的生物照片做成「低面數、照片貼圖」的模型，輸出成 src/models/<名稱>.js（格式和 bake_glb.py 相同）
# 用法：python3 -I scripts/photo_relief.py <照片> <輸出.js> <view> <長度> <厚度> <授權說明> [--rect x,y,w,h | --mask 遮罩.png] [--rot 角度] [--flip 1] [--align 1] [--wb 1]
#   --wb 1：水下照片偏藍時做白平衡
#   --align 1：先把身體長軸自動轉正（照片裡生物斜放時用），再做 --rot / --flip
#   --flip 1：左右翻轉（照片裡的魚頭朝右時用）
#   view：top（由上往下拍，蝦蟹、海參、螺；頭朝上）或 side（側面照，魚；頭朝左）
#   長度：模型頭到尾的長度（遊戲單位，約 2）；厚度：身體最厚處（top 是高度、side 是左右寬度）
#   沒給遮罩時，用 OpenCV GrabCut 依 --rect 框出的範圍自動去背
# 原理：去背後算每一點離輪廓多遠，越靠中間越厚，做出浮雕狀的網格；輪廓細節（腳、觸角、鰭）靠貼圖透明度剪出，所以網格可以很粗。
import base64, io, json, sys
import numpy as np, cv2
from PIL import Image

a = sys.argv[1:]; src, out, view, length, thick, credit = a[0], a[1], a[2], float(a[3]), float(a[4]), a[5]
opt = {a[i]: a[i + 1] for i in range(6, len(a) - 1, 2)}
img = cv2.imread(src, cv2.IMREAD_COLOR)
if '--mask' in opt:
    m = cv2.imread(opt['--mask'], cv2.IMREAD_GRAYSCALE); m = (m > 127).astype(np.uint8)
else:
    x, y, w, h = map(int, opt['--rect'].split(',')); m = np.zeros(img.shape[:2], np.uint8); bg = np.zeros((1, 65), np.float64); fg = np.zeros((1, 65), np.float64)
    cv2.grabCut(img, m, (x, y, w, h), bg, fg, 6, cv2.GC_INIT_WITH_RECT); m = np.isin(m, (1, 3)).astype(np.uint8)
if opt.get('--align') == '1':   # 把身體的長軸轉正（top 轉成直的、side 轉成橫的），只轉最小的角度
    r_ = max(3, int(min(m.shape) * .03)) | 1; body = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r_ * 2 + 1, r_ * 2 + 1)))   # 去掉腳和觸角，只看身體
    ys, xs = np.nonzero(body if body.any() else m); c = np.cov(np.vstack([xs, ys])); ev, vec = np.linalg.eigh(c); vx, vy = vec[:, 1]
    ang = np.degrees(np.arctan2(vy, vx)); ang = ang - 90 if view == 'top' else ang
    ang = (ang + 90) % 180 - 90; h_, w_ = m.shape; R = cv2.getRotationMatrix2D((w_ / 2, h_ / 2), ang, 1)
    cs, sn = abs(R[0, 0]), abs(R[0, 1]); nw, nh = int(h_ * sn + w_ * cs), int(h_ * cs + w_ * sn); R[0, 2] += nw / 2 - w_ / 2; R[1, 2] += nh / 2 - h_ / 2
    img = cv2.warpAffine(img, R, (nw, nh), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); m = cv2.warpAffine(m, R, (nw, nh), flags=cv2.INTER_NEAREST)
if '--rot' in opt:
    k = {'90': cv2.ROTATE_90_CLOCKWISE, '180': cv2.ROTATE_180, '270': cv2.ROTATE_90_COUNTERCLOCKWISE}[opt['--rot']]; img, m = cv2.rotate(img, k), cv2.rotate(m, k)
if opt.get('--flip') == '1': img, m = img[:, ::-1].copy(), m[:, ::-1].copy()
if opt.get('--wb') == '1':   # 水下照片偏藍：以生物身上的平均色做白平衡並調亮，再稍微偏暖（遊戲裡不能有藍光）
    f = img.astype(np.float32); mu = f[m > 0].mean(0); f = f * (125 / mu) * np.array([.85, 1., 1.12], np.float32); img = np.clip(f, 0, 255).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(m)   # 只留最大的一塊
if n > 1: m = (lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
cv2.imwrite(out.replace('.js', '.mask.png'), m * 255)   # 留給人檢查去背結果
ys, xs = np.nonzero(m); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1; pad = 4
x0, y0, x1, y1 = max(0, x0 - pad), max(0, y0 - pad), min(m.shape[1], x1 + pad), min(m.shape[0], y1 + pad)
img, m = img[y0:y1, x0:x1], m[y0:y1, x0:x1]
H, W = m.shape; S = 1024 / max(H, W); tw, th = round(W * S), round(H * S)
alpha = cv2.GaussianBlur(cv2.resize(m * 255, (tw, th), interpolation=cv2.INTER_LINEAR), (3, 3), 0)
rgba = np.dstack([cv2.cvtColor(cv2.resize(img, (tw, th), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB), alpha])
buf = io.BytesIO(); Image.fromarray(rgba).save(buf, 'WEBP', quality=80, method=6)
# 浮雕：距離轉換 → 厚度
d = cv2.distanceTransform(m, cv2.DIST_L2, 5); d = np.sqrt(d / d.max())
sg = max(H, W) / 56 * 1.2; d = cv2.GaussianBlur(d, (0, 0), sg) * m   # 抹平中線的稜角，網格才不會出現折痕
N = 56; step = max(H, W) / N; gx, gy = int(np.ceil(W / step)) + 1, int(np.ceil(H / step)) + 1
long_ = W if view == 'side' else H; sc = length / long_
def inside(i, j): x, y = min(W - 1, int(i * step)), min(H - 1, int(j * step)); return m[max(0, y - 2):y + 3, max(0, x - 2):x + 3].any()
idx = {}; P, UV, I = [], [], []
def vert(i, j, side):
    k = (i, j, side)
    if k not in idx:
        px, py = min(W - 1, i * step), min(H - 1, j * step); t = thick / 2 * d[int(py), int(px)]
        if view == 'top': P.append(((px - W / 2) * sc, t * 2, (py - H / 2) * sc))   # 頭朝上 = -z
        else: P.append((side * t, (H / 2 - py) * sc, (px - W / 2) * sc))      # 頭朝左 = -z
        UV.append((px / W, py / H)); idx[k] = len(P) - 1
    return idx[k]
sides = (1,) if view == 'top' else (1, -1)
for j in range(gy - 1):
    for i in range(gx - 1):
        if not (inside(i, j) or inside(i + 1, j) or inside(i, j + 1) or inside(i + 1, j + 1)): continue
        for s in sides:
            a_, b_, c_, d_ = vert(i, j, s), vert(i + 1, j, s), vert(i, j + 1, s), vert(i + 1, j + 1, s)
            I += [a_, c_, b_, b_, c_, d_] if (view == 'top') == (s > 0) else [a_, b_, c_, b_, d_, c_]
P = np.array(P, np.float32); lo, hi = P.min(0), P.max(0); hi = np.maximum(hi, lo + 1e-4)
Q = np.round((P - lo) / (hi - lo) * 65535 - 32768).astype(np.int16); U = np.round(np.array(UV) * 65535).astype(np.uint16)
b64 = lambda x: base64.b64encode(np.ascontiguousarray(x).tobytes()).decode()
js = f"""// 由 scripts/photo_relief.py 從照片產生，請勿手改
// {credit}
export default {{lo: {json.dumps([round(float(x), 5) for x in lo])}, hi: {json.dumps([round(float(x), 5) for x in hi])}, pos: '{b64(Q)}', uv: '{b64(U)}', idx: '{b64(np.array(I, np.uint16))}', tex: 'data:image/webp;base64,{base64.b64encode(buf.getvalue()).decode()}'}};
"""
open(out, 'w').write(js)
print(out, len(P), 'verts', len(I) // 3, 'tris', len(js) // 1024, 'KB', 'tex', buf.tell() // 1024, 'KB')
