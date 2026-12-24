# Maestro

> 沒有鋼琴，現在就能練琴。用鏡頭看出你用哪根手指、拍子準不準，彈完告訴你最該修的一個地方。
> 由[音樂盒鋼琴教育中心](https://musicboxpiano.com/)製作：<https://maestro.musicboxpiano.com>

## 核心想法：一根手指就是一個琴鍵

初學第一個月，手固定在「五指位置」不移動。所以鏡頭只需要回答「哪根手指按下去」，不必猜指尖落在哪個座標。手舉在空中或放在桌上都可以，看的是手指的動作。
畫面上的琴鍵是依指尖位置畫出來的，只負責讓人看懂，不參與判斷。

## 頁面

| 路徑 | 內容 |
|---|---|
| `/` | 首頁試彈、今天的練習、12 課、練習畫面（`#/start`、`#/l/<課>`、`#/hw=…`、`#/report=…`） |
| `/teacher/` | 老師出作業（內建曲目或簡譜），用連結傳給學生 |
| `/no-piano/` | 文章：沒有鋼琴怎麼練琴 |
| `/songs/`、`/songs/<曲名>/` | 每首曲子的五線譜、簡譜與指法。建置時由 `tools/songs.mjs` 產生，文案在 `src/studio/songPages.js` |

流量統計在 `src/studio/stats.js`（GA4，和官網同一個資源）。`/teacher/`、作業和回報不統計，因為網址裡有學生小名。

沒有後端。作業與回報編在網址 `#` 後面，練習紀錄存在 localStorage，影像不離開裝置。

## 設計

顏色、元件與動態的規則在 [DESIGN.md](DESIGN.md)，實際長相在 `/design/`。五隻黏土小怪對應指號 1 到 5。改過 `src/studio/clay.js` 後，跑 `node tools/bake.mjs` 重拍 `public/clay/` 的圖片。

## 程式（`src/studio/`）

```
camera（MediaPipe）→ handModel（左右手）→ tapDetector（哪根手指敲了）→ practice
                                                               ├ judge（等你彈／跟拍／診斷）
content（曲目、課程）→ theory（簡譜 → 樂譜事件）→ staff（五線譜）   └ plan / store / share
```

`tapDetector`、`handModel`、`judge`、`theory`、`plan`、`share` 都是純函數，測試在 `test/studio/`。

- 加曲子：`content.js` 的 `PIECES`，旋律用簡譜 1–5。測試會檢查每小節是不是四拍。
- 調敲擊靈敏度：`tapDetector.js` 的 `TAP_DEFAULTS`。
- 導回官網的卡片：`cta.js`。只寫官網查得到的事實，連結都帶 `utm_source=maestro`。

## 開發

```bash
npm install
npm run dev      # http://localhost:5173（鏡頭需要 localhost 或 HTTPS）
npm test
npm run build    # 產出 dist/，由 wrangler.jsonc 部署
```

## 授權

鋼琴取樣：Salamander Grand Piano V3，Alexander Holm，CC BY 3.0。音樂符號輪廓：Bravura，SIL OFL 1.1。手部模型：MediaPipe Hand Landmarker，Apache 2.0。
