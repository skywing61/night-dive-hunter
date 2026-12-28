# 第三方素材

## 橫帶石斑魚模型

- 來源：Nachat 的 [Aquarium gallery](https://cda-social.github.io/aquarium/models-gallery.html)，經 [henry-luo/polyaqua](https://github.com/henry-luo/polyaqua)（模型代號 `nachat-fish/akahata`）取得
- 授權：[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)（公眾領域，可自由使用與改作，不強制署名；這裡仍註明出處）
- 修改：用 `source/scripts/bake_glb.py` 保留原模型的照片貼圖（縮成 1024 寬的 WebP，魚鰭靠透明度剪出形狀），網格轉成遊戲的座標與大小；遊戲載入時再壓掉藍色與過亮的白色。
- 產生的檔案：`source/src/models/akahata.js`

## 其他八種生物的照片

八種生物的貼圖都來自 [iNaturalist](https://www.inaturalist.org/) 上的開放授權照片。修改方式：去背、裁切、把身體轉正、部分照片做白平衡與調亮（壓掉水裡的藍色），再用 `source/scripts/photo_relief.py` 做成低面數的浮雕網格；遊戲載入時會再壓低藍色。產生的檔案在 `source/src/models/`。

| 生物 | 檔案 | 攝影者 | 授權 | 原始照片 |
| --- | --- | --- | --- | --- |
| 密毛龍蝦 | `lobster.js` | Анна Митрошенкова | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 195920656](https://www.inaturalist.org/observations/195920656)（紅海） |
| 紅斑瓢蟹 | `crab.js` | Ben Keen | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [觀察 140235447](https://www.inaturalist.org/observations/140235447)（夏威夷） |
| 鱗突擬扇蝦 | `slipper.js` | Lucy Keith-Diagne | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 67404504](https://www.inaturalist.org/observations/67404504)（夏威夷） |
| 琵琶蝦 | `thenus.js` | insect ID | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 326779739](https://www.inaturalist.org/observations/326779739)（越南，只鑑定到扁蝦屬 *Thenus*） |
| 黃疣海參 | `seacuc.js` | Susan Prior | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 99600856](https://www.inaturalist.org/observations/99600856)（諾福克島） |
| 銀口蠑螺 | `turban.js` | Takaaki Hattori | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 74508546](https://www.inaturalist.org/observations/74508546)（沖繩） |
| 康德鋸鱗魚 | `soldier.js` | Roger Rittmaster | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 21425552](https://www.inaturalist.org/observations/21425552)（瓜加林環礁） |
| 紅紫鸚哥魚 | `parrot.js` | Cricket Raspet | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 327524447](https://www.inaturalist.org/observations/327524447)（夏威夷） |

照片的拍攝地只用來取外觀，遊戲場景仍是西太平洋珊瑚礁。遊戲選單的「素材來源」也列出這些出處。

## Three.js

3D 使用 [Three.js](https://threejs.org/)（MIT 授權），已內嵌在 `夜礁獵手.html` 裡。
