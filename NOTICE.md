# 第三方素材

## 橫帶石斑魚模型

- 來源：Nachat 的 [Aquarium gallery](https://cda-social.github.io/aquarium/models-gallery.html)，經 [henry-luo/polyaqua](https://github.com/henry-luo/polyaqua)（模型代號 `nachat-fish/akahata`）取得
- 授權：[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)（公眾領域，可自由使用與改作，不強制署名；這裡仍註明出處）
- 修改：用 `source/scripts/bake_glb.py` 保留原模型的照片貼圖（縮成 1024 寬的 WebP，魚鰭靠透明度剪出形狀），網格轉成遊戲的座標與大小；遊戲載入時再壓掉藍色與過亮的白色。
- 產生的檔案：`source/src/models/akahata.js`

## Three.js

3D 使用 [Three.js](https://threejs.org/)（MIT 授權），已內嵌在 `夜礁獵手.html` 裡。
