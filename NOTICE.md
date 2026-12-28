# 第三方素材

## 生物的照片

九種生物的立體模型都是自己設計的（`source/src/creatures.js`）。身體輪廓和表面花紋取自 [iNaturalist](https://www.inaturalist.org/) 上的開放授權照片：用 `source/scripts/photo_skin.py` 去背、裁切、把身體轉正，部分照片做白平衡與調亮（壓掉水裡的藍色），再量出身體輪廓；遊戲把照片由上方或側面投影到模型表面，載入時再壓低藍色。腳、螯、觸角、眼睛是另外做的零件。產生的檔案在 `source/src/skins/`。

| 生物 | 檔案 | 攝影者 | 授權 | 原始照片 |
| --- | --- | --- | --- | --- |
| 橫帶石斑魚 | `grouper.js` | portioid | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 187346421](https://www.inaturalist.org/observations/187346421) |
| 密毛龍蝦 | `lobster.js` | Анна Митрошенкова | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 195920656](https://www.inaturalist.org/observations/195920656)（紅海） |
| 紅斑瓢蟹 | `crab.js` | Ben Keen | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [觀察 140235447](https://www.inaturalist.org/observations/140235447)（夏威夷） |
| 鱗突擬扇蝦 | `slipper.js` | Lucy Keith-Diagne | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 67404504](https://www.inaturalist.org/observations/67404504)（夏威夷） |
| 琵琶蝦 | `thenus.js` | insect ID | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 326779739](https://www.inaturalist.org/observations/326779739)（越南，只鑑定到扁蝦屬 *Thenus*） |
| 黃疣海參 | `seacuc.js` | Susan Prior | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 99600856](https://www.inaturalist.org/observations/99600856)（諾福克島） |
| 銀口蠑螺 | `turban.js` | Takaaki Hattori | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 74508546](https://www.inaturalist.org/observations/74508546)（沖繩） |
| 康德鋸鱗魚 | `soldier.js` | portioid | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 219736143](https://www.inaturalist.org/observations/219736143) |
| 紅紫鸚哥魚 | `parrot.js` | Cricket Raspet | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [觀察 327524447](https://www.inaturalist.org/observations/327524447)（夏威夷） |

照片的拍攝地只用來取外觀，遊戲場景仍是西太平洋珊瑚礁。遊戲選單的「素材來源」也列出這些出處。

## Three.js

3D 使用 [Three.js](https://threejs.org/)（MIT 授權），已內嵌在 `夜礁獵手.html` 裡。
