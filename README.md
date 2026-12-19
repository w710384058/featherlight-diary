# 羽光日記 Featherlight Diary · v2

保留第一版粉色系設計，改為可獨立部署至自己 Cloudflare 帳號的公開部落格。前端使用 React/Vite，後端使用 Cloudflare Workers + D1。只有後台需要輸入密碼，已發布的文章可供所有訪客閱讀。

## 首次部署（Windows / macOS / Linux）

### 1. 建立 GitHub Repository

1. 建立新的 repository，例如 `featherlight-diary`（可設 Private）。
2. 將此專案解壓縮，把解壓後的專案檔案放在 repository 根目錄，不要再套多一層資料夾。
3. 使用 GitHub Desktop、GitHub 網頁上傳，或 Git CLI 提交到 `main`。
4. 不要將真實密碼、Cloudflare API Token、`.dev.vars`、`.env` 或 `node_modules` 上傳。

### 2. Cloudflare 帳號與工具

- 到 https://dash.cloudflare.com/sign-up 註冊並驗證帳號。
- 電腦安裝 Node.js 22.13 以上（建議 Node.js 24 LTS）與 Git。
- 打開 PowerShell / Terminal，在專案根目錄執行以下命令：

```sh
npm ci
npx wrangler login
npx wrangler d1 create featherlight-diary-db
```

瀏覽器會出現 Cloudflare 授權頁面，由你本人確認帳號與權限。

建立 D1 後取得 database ID。打開 `wrangler.jsonc`，把全零的 `database_id` 改為你的 D1 資料庫 ID，其他欄位保留。若 wrangler 已自動填寫，確認其值正確即可。資料庫 ID 不是密碼。若 Worker 名稱已存在，可將 `name` 改成喜歡且可用的名稱。

```sh
npm run db:remote
npm run deploy
```

部署完成會回傳屬於你的 `workers.dev` 網址。第一次部署尚未設定管理密碼，只能公開閱讀範例，無法登入管理後台。

### 3. 設定自己的管理密碼（不可放進 GitHub）

```sh
npx wrangler secret put ADMIN_PASSWORD
```

終端機將安全提示你輸入密碼。請設定至少 16 字元、獨立且不重複使用的強密碼。也可在 Cloudflare 控制台找到 Worker → Settings → Variables and Secrets，新增 Secret 類型的 `ADMIN_PASSWORD`。不要用普通公開變數、不要寫在程式中。完成後重新整理網站，從右上角「管理登入」進入後台。

### 4. 啟用 GitHub 自動部署（選用，建議）

將更新過 D1 ID 的 `wrangler.jsonc` 提交到 GitHub。Cloudflare Dashboard → Workers & Pages → 選取剛部署的 Worker → Settings → Build / Git integration，連接你的 GitHub repository。設定：

- Production branch: `main`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

如果需要執行新的 D1 migration，可在自己已登入的本機先執行 `npm run db:remote`。日常修改文章不需要重新部署，資料會直接存入 D1。未來更新程式碼才需要 commit/push。

官方說明： https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
D1 migration： https://developers.cloudflare.com/d1/reference/migrations/

## 日常使用

- 訪客：首頁、分類、搜尋、閱讀與留言不需登入。
- 管理者：右上角管理登入，以密碼驗證，新增/編輯/刪除文章、上傳封面、草稿與發布。
- 留言預設待審核，管理者在留言小屋按「核准公開」才會顯示；也可以刪除。
- 解憂雜貨店：訪客無須提供姓名或帳號，可同意公開後遞交匿名來信；來信預設不公開。管理者登入後進入「解憂管理」，可回信並公開、修改回信、取消公開或刪除來信。公開的來信與版主回信供所有訪客閱讀，並非私人通訊。
- 解憂功能新增 `0002_worries.sql` migration；既有 Worker 更新後首次使用解憂功能時，會自動建立新表（不影響原有文章和留言）。也可執行 `npm run db:remote` 正式套用 migration。
- 寫作小屋的內文編輯器支援選取文字後調整字級、文字顏色、文字底色、粗體、斜體、底線、刪除線、清單及粉色引言區塊（選取段落後點擊「引言」，再次點擊可取消），格式會隨草稿與發布文章儲存。舊的純文字文章仍可瀏覽與編輯。
- 新文章發布後首頁會用真實文章取代原本的範例文章。
- 封面由瀏覽器壓縮至 JPEG，主要資料永久儲存在你的 D1，而不是 GitHub。
- 這是獨立版本：第一版 ChatGPT Sites 資料庫與新的 D1 不共用。如果你已經在第一版撰寫文章，需另行搬移，原站不受影響。

## 本機驗證

```sh
npm ci
npm run typecheck
npm run build
npm test
npm run db:local
```

若想本機開發，複製 `.dev.vars.example` 為 `.dev.vars`，將範例設定改成自己的測試密碼（至少 16 字元），再執行 `npm run dev`。此檔已列入 .gitignore。正式網站使用 HTTPS 和 Secure cookie，因此正式登入測試請在 HTTPS 部署網址進行。測試使用 Miniflare 的隔離 D1 資料庫，不會操作正式資料。

## 安全及限制

- 管理密碼經伺服器端比較，不在前端 bundle 中，也沒有預設通用密碼。
- 隨機 session token 儲存於 Secure、HttpOnly、SameSite=Strict cookie，D1 只儲存 token 的 HMAC，8 小時有效；登出會撤銷 session，改密碼會使既有 session 失效。
- 所有寫入請求驗證同源 Origin；管理操作必須有有效 session；匿名訪客無法取得草稿或待審留言。
- 有 IP 與全站登入次數限制、留言頻率限制。訪客愛心以對 IP 的 HMAC 去重，同一網路的多位訪客可能被計算為一個，屬第一版防濫用取捨。
- 使用免費方案仍需遵守 Cloudflare Workers/D1 配額，流量或資源超額時可能限制服務；請在 Cloudflare 控制台監控用量。
- 專案不含任何真實登入資料或第一版使用者文章。不要把匯出的私人草稿放在公開 repository。



- 溫柔語錄只需要填寫文章摘要即可儲存草稿或發布，標題選填（留空會自動取語錄開頭），不顯示內文編輯器。舊文內文仍保留；其他分類維持原本的完整文章編輯方式。
