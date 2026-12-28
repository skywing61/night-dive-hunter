# 把開放授權的 GLB 模型轉成遊戲用的貼圖網格，輸出成 src/models/<名稱>.js
# 用法：python3 -I scripts/bake_glb.py <輸入.glb> <輸出.js> <授權說明>
# 保留原模型的照片貼圖（縮成 1024 寬的 WebP，含透明度，魚鰭靠透明度剪出形狀），網格轉成遊戲的座標與大小。
import base64, io, json, struct, sys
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
    return arr
prim = j['meshes'][0]['primitives'][0]
P = acc(prim['attributes']['POSITION']).astype(np.float32); UV = acc(prim['attributes']['TEXCOORD_0']).astype(np.float32); I = acc(prim['indices']).astype(np.uint32).ravel()
t = j['textures'][j['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]
img = j['images'][t['source'] if 'source' in t else t['extensions']['EXT_texture_webp']['source']]
bv = j['bufferViews'][img['bufferView']]
tex = Image.open(io.BytesIO(binc[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGBA')
tex = tex.resize((1024, round(1024 * tex.height / tex.width)), Image.LANCZOS)
buf = io.BytesIO(); tex.save(buf, 'WEBP', quality=82, method=6)
# 轉向：GLB 的魚頭朝 +x，遊戲裡頭朝 -z；長度縮放成約 2 單位，置中
P = np.stack([P[:, 2], P[:, 1], -P[:, 0]], 1)
lo, hi = P.min(0), P.max(0); P = (P - (lo + hi) / 2) * (2.0 / (hi[2] - lo[2]))
lo, hi = P.min(0), P.max(0)
Q = np.round((P - lo) / (hi - lo) * 65535 - 32768).astype(np.int16)
U = np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16)
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
js = f"""// 由 scripts/bake_glb.py 從 {src.split('/')[-1]} 產生，請勿手改
// {credit}
export default {{lo: {json.dumps([round(float(x), 5) for x in lo])}, hi: {json.dumps([round(float(x), 5) for x in hi])}, pos: '{b64(Q)}', uv: '{b64(U)}', idx: '{b64(I.astype(np.uint16))}', tex: 'data:image/webp;base64,{base64.b64encode(buf.getvalue()).decode()}'}};
"""
open(out, 'w').write(js)
print(out, len(P), 'verts', len(I) // 3, 'tris', len(js) // 1024, 'KB', 'tex', buf.tell() // 1024, 'KB')
