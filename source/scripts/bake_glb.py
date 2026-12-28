# 把開放授權的 GLB 模型烘成遊戲用的頂點色網格，輸出成 src/models/<名稱>.js
# 用法：python3 -I scripts/bake_glb.py <輸入.glb> <輸出.js> <授權說明>
# 遊戲只用頂點色（避開藍光給手電筒辨識），所以把貼圖顏色取樣到每個頂點，貼圖本身不帶進遊戲。
import base64, io, json, math, struct, sys
import numpy as np
from PIL import Image

src, out, credit = sys.argv[1], sys.argv[2], sys.argv[3]
data = open(src, 'rb').read()
o, chunks = 12, []
while o < len(data):
    l, t = struct.unpack('<II', data[o:o + 8]); chunks.append(data[o + 8:o + 8 + l]); o += 8 + l
j, binc = json.loads(chunks[0]), chunks[1]
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0); n = NC[a['type']]; dt = np.dtype(CT[a['componentType']])
    stride = bv.get('byteStride', 0) or dt.itemsize * n
    raw = np.frombuffer(binc, dtype=np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * n, offset=start)
    arr = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], dt.itemsize * n), strides=(stride, 1)).copy().view(dt).reshape(a['count'], n)
    if a.get('normalized'): arr = arr.astype(np.float32) / np.iinfo(dt).max
    return arr.astype(np.float32) if dt != np.uint32 and dt != np.uint16 else arr
prim = j['meshes'][0]['primitives'][0]
P = acc(prim['attributes']['POSITION']); UV = acc(prim['attributes']['TEXCOORD_0']); I = acc(prim['indices']).astype(np.uint32).ravel()
t = j['textures'][j['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]
img = j['images'][t['source'] if 'source' in t else t['extensions']['EXT_texture_webp']['source']]
bv = j['bufferViews'][img['bufferView']]; tex = np.asarray(Image.open(io.BytesIO(binc[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGBA'), dtype=np.float32)
H, W = tex.shape[:2]
def texel(u, v):   # 雙線性取樣，回傳 RGBA
    x = (u % 1) * W - .5; y = (v % 1) * H - .5
    x0, y0 = int(math.floor(x)) % W, int(math.floor(y)) % H; fx, fy = x - math.floor(x), y - math.floor(y)
    x1, y1 = (x0 + 1) % W, (y0 + 1) % H
    return tex[y0, x0] * (1 - fx) * (1 - fy) + tex[y0, x1] * fx * (1 - fy) + tex[y1, x0] * (1 - fx) * fy + tex[y1, x1] * fx * fy
def sample(u, v):   # 周圍 3×3 平均，免得細線條閃爍
    return sum(texel(u + du / W, v + dv / H)[:3] for du in (-1, 0, 1) for dv in (-1, 0, 1)) / 9
# 魚鰭在原模型裡是一片四邊形，靠貼圖的透明度剪出形狀；遊戲不用透明度，所以把半透明的三角形細切，只留下不透明的部分
P, UV = list(map(tuple, P)), list(map(tuple, UV)); tris = []; mids = {}
def split(a, b, c, depth):
    alphas = [texel(*UV[k])[3] for k in (a, b, c)]
    cu = [(UV[a][i] + UV[b][i] + UV[c][i]) / 3 for i in (0, 1)]; ac = texel(*cu)[3]
    if min(alphas + [ac]) > 200: tris.append((a, b, c)); return
    if depth == 0:
        if ac > 128: tris.append((a, b, c))
        return
    def mid(i, j):
        key = (min(i, j), max(i, j))
        if key not in mids: P.append(tuple((P[i][k] + P[j][k]) / 2 for k in range(3))); UV.append(tuple((UV[i][k] + UV[j][k]) / 2 for k in range(2))); mids[key] = len(P) - 1
        return mids[key]
    ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
    for t in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)): split(*t, depth - 1)
for t in range(0, len(I), 3): split(int(I[t]), int(I[t + 1]), int(I[t + 2]), 3)
used = sorted({k for t in tris for k in t}); remap = {k: i for i, k in enumerate(used)}
P = np.array([P[k] for k in used], dtype=np.float32); UV = [UV[k] for k in used]; I = np.array([remap[k] for t in tris for k in t], dtype=np.uint32)
C = np.array([sample(u, v) for u, v in UV]).clip(0, 255).astype(np.uint8)
# 轉向：GLB 的魚頭朝 +x，遊戲裡頭朝 -z；長度縮放成約 2 單位，置中
P = np.stack([P[:, 2], P[:, 1], -P[:, 0]], 1)
lo, hi = P.min(0), P.max(0); s = 2.0 / (hi[2] - lo[2]); ctr = (lo + hi) / 2
P = (P - ctr) * s
lo, hi = P.min(0), P.max(0)
Q = np.round((P - lo) / (hi - lo) * 65535 - 32768).astype(np.int16)
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
js = f"""// 由 scripts/bake_glb.py 從 {src.split('/')[-1]} 產生，請勿手改
// {credit}
export default {{lo: {json.dumps([round(float(x), 5) for x in lo])}, hi: {json.dumps([round(float(x), 5) for x in hi])}, pos: '{b64(Q)}', col: '{b64(C)}', idx: '{b64(I.astype(np.uint16))}'}};
"""
open(out, 'w').write(js)
print(out, len(P), 'verts', len(I) // 3, 'tris', len(js) // 1024, 'KB', 'size', (hi - lo).round(3))
