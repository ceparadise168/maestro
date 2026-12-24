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
| `/songs/`、`/songs/<曲名>/` | 每首曲子的五線譜、簡譜或音名、指法 |
| `/en/`、`/ja/`、`/ko/`、`/es/`、`/de/`、`/fr/` | 同樣的頁面，其他六種語言 |

所有頁面都在建置時由 `tools/site.mjs` 產生（含 sitemap 與 hreflang），產出不進版控。改版型改這支，改文案改 `src/i18n/`；開發中改了頁面文案，要重啟 `npm run dev`。

沒有後端。作業與回報編在網址 `#` 後面，練習紀錄存在 localStorage，影像不離開裝置。

## 多語言

| 檔案 | 放什麼 |
|---|---|
| `src/i18n/index.js` | 語言清單。`L` 是目前語言的文字，每頁只載入自己那一份 |
| `src/i18n/<語言>.js` | 練習介面、課程、診斷建議 |
| `src/i18n/pages/<語言>.js` | 首頁、文章、曲譜頁的文案，只在建置時用 |

不是逐字翻譯，各地內容本來就不同。改的時候請守住這些：

- **音名**：英 C D E、德 C D E…H（德國的 B 是降 B）、日ドレミ、韓도레미、西 Do Re Mi、法 Do Ré Mi。老師出作業打哪一種都讀得懂。數字簡譜只給中文版，其他語言寫音名。
- **曲子**：每種語言自己選曲、排序、用當地歌名。〈小蜜蜂〉在日本是ちょうちょう、韓國是나비야，旋律結尾也不同（`beeJa`、`beeKo`）。不引用還有著作權的歌詞，只收公版旋律。視覺和手指角色各國一樣，差異放在曲目：西語有 Los pollitos dicen，德語有 Alle meine Entchen，日語有かえるの合唱，法語有 Fais dodo。
- **手指**：一律先講號碼。「中指」只當標示，不叫人單獨舉起來；手掌朝下。
- **完成記號**：日、韓用 ○，因為 ✓ 在日本的作業上可能是「錯」。
- **分享**：台、日 LINE，西、德、法 WhatsApp，英、韓用系統分享選單。
- **稱呼**：德文學習者 du、老師 Sie；法文 vous；西文 tú，避開有性別的稱呼。
- **語言選單**只寫語言名稱，不放國旗。不自動轉址，只提示。
- 音樂盒在彰化，其他語言不推銷到店，只註明出處，建議在當地租琴、找老師。

加一種語言：`index.js` 加一筆、補兩個翻譯檔、在 `tools/site.mjs` 選字型、在 `lang.js` 加提示文字，再跑 `node tools/og.mjs` 拍分享圖。`test/studio/i18n.test.js` 會檢查有沒有漏翻。

## 設計

顏色、元件與動態的規則在 [DESIGN.md](DESIGN.md)，實際長相在 `/design/`。五隻黏土小怪對應指號 1 到 5。改過 `src/studio/clay.js` 後，跑 `node tools/bake.mjs` 重拍 `public/clay/` 的圖片。

## 程式（`src/studio/`）

```
camera（MediaPipe）→ handModel（左右手）→ tapDetector（哪根手指敲了）→ practice
                                                               ├ judge（等你彈／跟拍／診斷）
content（曲目、課程）→ theory（簡譜 → 樂譜事件）→ staff（五線譜）   └ plan / store / share
```

`tapDetector`、`handModel`、`judge`、`theory`、`plan`、`share` 都是純函數，測試在 `test/studio/`。

- 加曲子：`content.js` 的 `PIECES`，歌名寫在各語言的 `lessons`，旋律用簡譜 1–5。三拍子加 `beatsPerBar: 3`，測試會檢查每小節的拍數。超過五個音的旋律用 `relay()`：小寫 `e f g a b` 是左手、大寫 `C D E F G` 是右手，兩手靠在一起輪流彈。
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
