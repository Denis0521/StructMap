# 結構圖工具 StructMap

手機優先的結構圖 PWA，單一 `index.html`，無框架、無建置步驟，GitHub Pages 部署。

## 功能
- 方框新增、拖曳、縮放、直排/橫排文字，文字自動換行、方框依內容自動長大
- 子項 / 同層新增、複製方框與整個子樹、智慧折線連線與箭頭
- 自動排版（樹狀整理）、多選對齊與等距排列
- 填色、圓角、陰影、五種字體（明體/楷體/圓體/芫荽體，選用時才載入）
- 復原/重做、本機多份儲存、匯入 JSON、匯出全部結構備份
- 匯出 PDF（列印）、PNG（透明/白底）、SVG；PNG/SVG 會嵌入用到的字體子集
- 雲端備份：同步碼上傳/還原全部結構（Cloudflare Worker `structmap-backup`，保留 7 個舊版本，300 天未更新自動刪除；Worker 原始碼在 `worker/worker.js`，KV namespace `structmap-backup`）
- 離線可用（Service Worker），畫面位置與縮放會記住

## 資料
資料存在瀏覽器 localStorage（`sd_cur` 目前結構、`sd_saves` 已儲存結構）。
匯入的檔案會先驗證與清理欄位；損壞的目前結構會備份到 `sd_cur_corrupted`。
重要結構請用「檔案 → 匯出全部結構（備份）」定期備份。
