# 夜礁獵手 Night Dive Hunter

用手電筒玩的夜間浮潛投影遊戲。把遊戲投影到牆上，手電筒照到哪裡，哪裡才看得到海底；照住生物 1 秒就抓到並得分。

A projection game played with a real flashlight: the reef is only visible where your light hits the wall, and holding the light on a creature for one second catches it.

## 需要準備

- 投影機與電腦
- 網路鏡頭（能看到整個投影畫面，固定不動）
- 一支手電筒，**白光**最好；偏黃或太暗的可能認不到
- 較暗的房間
- Chrome 或 Edge

沒有這些設備也可以選滑鼠模式試玩。

## 怎麼玩

1. 下載 `夜礁獵手.html`，用 Chrome 或 Edge 打開。只有這一個檔案，不需要安裝。
2. 先關掉手電筒，選擇用鏡頭玩，並允許使用鏡頭。遊戲會自動校正，約半分鐘。
3. 畫面請你照牆時，打開手電筒照一下；沒照會自動跳過。
4. 把光照進「開始」圓圈，就出發了。

場景是西太平洋珊瑚礁淺海的夜晚，生物、珊瑚和礁石上的小動物都住在這片海。九種生物都是真實物種，抓到時畫面下方會介紹牠的中文名、學名和習性。

| 生物 | 學名 | 分數 | 出現在 |
|---|---|---|---|
| 紅紫鸚哥魚（睡覺中，每回合會遇到幾隻） | *Scarus rubroviolaceus* | 8 | 礁石 |
| 密毛龍蝦 | *Panulirus penicillatus* | 5 | 礁石 |
| 鱗突擬扇蝦 | *Scyllarides squammosus* | 4 | 礁石 |
| 琵琶蝦（東方扁蝦） | *Thenus orientalis* | 4 | 沙溝 |
| 康德鋸鱗魚 | *Myripristis kuntee* | 3 | 水中 |
| 橫帶石斑魚 | *Epinephelus fasciatus* | 3 | 水中 |
| 紅斑瓢蟹 | *Carpilius maculatus* | 2 | 礁石 |
| 黃疣海參 | *Holothuria hilla* | 2 | 礁石、沙地 |
| 銀口蠑螺 | *Turbo argyrostomus* | 1 | 礁石 |

每種生物的外觀、棲地依據與出處見 [物種考究.md](物種考究.md)。

目前一次支援一支手電筒。

## 按鍵

| 按鍵 | 功能 |
|---|---|
| C | 重新校正 |
| Shift + C | 忘掉手動點的四個角，改回自動校正 |
| P | 顯示鏡頭辨識預覽 |
| B | 切換辨識方式（看顏色／只比亮度） |
| D | 存診斷檔（**裡面有鏡頭畫面**，分享前請先看過） |
| [ 和 ] | 調整靈敏度 |
| , 和 . | 調整燈光範圍 |
| F | 全螢幕 |
| Esc | 回選單 |

## 隱私

鏡頭畫面只在你的電腦上處理，不會上傳。連上網路時，頁面會向 Google Fonts 下載字型；沒有網路也能玩。

## 自己建置

需要 Node.js：

```
cd source
npm ci
node build.mjs
```

成品是 `source/dist/index.html`，內容和 `夜礁獵手.html` 相同。

- `src/main.js`：遊戲流程、鏡頭與校正
- `src/detector.js`：手電筒辨識與追蹤
- `src/creatures.js`、`src/reef.js`、`src/view.js`：生物、礁岩與燈光；生物用照片貼圖模型，礁岩由程式產生
- `src/models/`：帶照片貼圖的模型。`scripts/bake_glb.py` 從開放授權的 GLB 轉換，`scripts/photo_relief.py` 從一張生物照片做出低面數的浮雕模型（需要 Python、numpy、Pillow、opencv-python-headless）。來源與授權見 [NOTICE.md](NOTICE.md)

辨識方式：遊戲畫面刻意偏黃、幾乎沒有藍光，鏡頭看到藍光比例特別高的地方就是手電筒。所以新增素材時，請避開藍色和白色。

3D 使用 [Three.js](https://threejs.org/)（MIT 授權）。
