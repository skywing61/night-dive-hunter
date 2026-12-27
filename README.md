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

| 生物 | 分數 |
|---|---|
| 大鸚哥魚 | 8 |
| 龍蝦 | 5 |
| 犀牛蝦 | 4 |
| 魚 | 3 |
| 螃蟹 | 2 |
| 蠑螺 | 1 |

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
- `src/creatures.js`、`src/reef.js`、`src/view.js`：生物、礁岩與燈光，模型都由程式產生

辨識方式：遊戲畫面刻意偏黃、幾乎沒有藍光，鏡頭看到藍光比例特別高的地方就是手電筒。所以新增素材時，請避開藍色和白色。

3D 使用 [Three.js](https://threejs.org/)（MIT 授權）。
