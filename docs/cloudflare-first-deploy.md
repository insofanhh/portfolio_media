# Deploy portfolio lên Cloudflare lần đầu

Cập nhật ngày 09/12/2026. Thực hiện theo thứ tự. Website dùng Workers + vinext, TiDB, R2; không cần Vercel. Mã nguồn vẫn dùng Next.js cho local. Không chọn Pages/static export vì website có admin, session, API và database.

Các từ thường gặp: **Worker** là nơi chạy web/API; **bucket** là kho tệp; **Secret** là cấu hình bí mật; **deploy** là đưa phiên bản mới lên mạng. R2 lưu tệp, không chạy FFmpeg. TiDB vẫn là database hiện tại, không phải D1.

## 1. Chuẩn bị trên máy tính

1. Cài Node.js 24.22.0 trở lên trong nhánh 24 từ https://nodejs.org/en/download. Mở lại PowerShell sau cài đặt. Chạy `node --version`: phải là `v24.22.0` hoặc bản 24 mới hơn.
2. Mở PowerShell trong thư mục dự án:

```powershell
Set-Location C:\laragon\www\Portfolio_media
npm ci
```

Nếu nhận EBADENGINE, nâng Node theo bước trên. Không chạy lại `vinext init`: repository đã có cấu hình. Không thêm Wrangler/OpenNext vào cấu hình này.

## 2. Tạo Worker trống để lấy địa chỉ website

Từ màn hình Account home trong ảnh của bạn:

1. Bấm **Compute** ở menu bên trái, mở **Workers & Pages**. Nếu không thấy, dùng Quick search gõ `Workers & Pages`.
2. Bấm **Create application**, chọn **Start with Hello World** hoặc luồng tạo Worker tương đương; không chọn Pages.
3. Đặt tên chính xác `portfolio`, bấm **Deploy**. Đây mới là trang mẫu của Cloudflare.
4. Nếu tài khoản chưa có Workers subdomain, đặt subdomain khi Cloudflare yêu cầu. Địa chỉ thu được có dạng `https://portfolio.TEN-CUA-BAN.workers.dev`.
5. Sao chép URL HTTPS này. Mở thử, trang Hello World hiện ra là đúng. Mã portfolio sẽ thay trang mẫu ở bước 8.
6. Lấy **Account ID** trong Account home/Account details hoặc Worker Overview. Account ID không phải Zone ID. Đó cũng là chuỗi ID tài khoản trong URL dashboard bạn đang mở.

Chưa cần đổi DNS hay mua domain. Workers Free có giới hạn CPU thấp; SSR và scrypt đăng nhập cần đo trên tài khoản thực tế. Chỉ chọn Workers Paid nếu cần sau khi xem hạn mức/giá; tài liệu này không tự kích hoạt gói trả phí.

Để vận hành đầy đủ SSR/admin, nên dự trù Workers Paid: mức tối thiểu hiện tại 5 USD/tháng cho tài khoản, có phí vượt mức; R2 tính riêng và có phần sử dụng miễn phí. Xem [giá Workers](https://developers.cloudflare.com/workers/platform/pricing/) và [giá R2](https://developers.cloudflare.com/r2/pricing/) trước khi xác nhận thanh toán. Đây không phải cam kết tổng hóa đơn 5 USD/tháng.

## 3. Bật R2 và tạo hai bucket

1. Menu trái **Storage & databases → R2 → Overview** (có thể hiển thị R2 Object Storage).
2. Nếu R2 chưa bật, Cloudflare có thể yêu cầu thêm phương thức thanh toán và xác nhận subscription. Bạn tự xem điều khoản/giá và hoàn tất trên dashboard.
3. Bấm **Create bucket**, tên `portfolio-media-private`. Chọn vị trí Asia Pacific nếu giao diện cho lựa chọn, storage class Standard.
4. Tạo thêm bucket `portfolio-media-public` tương tự.

| Bucket | Nội dung | Cho phép công khai |
| --- | --- | --- |
| portfolio-media-private | Bản gốc, draft, derivatives chưa xuất bản | Không |
| portfolio-media-public | Chỉ derivatives của tác phẩm đã publish | Có |

Không upload bản gốc vào bucket public. Bucket cache `portfolio-response-store-cache-bodies` được cấu hình deploy tạo/dùng riêng; cũng giữ private, không bật public cho cache.

**Địa chỉ media public:** mở `portfolio-media-public → Settings`. Nếu đã có domain riêng, dùng **Custom Domains → Add** với subdomain như `media.example.com`; đợi Active và lấy `https://media.example.com`. Domain phải nằm trong cùng tài khoản Cloudflare. Không tự dùng một domain công ty trong ảnh nếu nó không dành cho portfolio.

Nếu chỉ thử nghiệm và chưa chọn domain, trong bucket public chọn **Public Development URL → Enable**, xác nhận theo dashboard và sao chép `https://pub-....r2.dev`. R2.dev bị rate limit và dành cho thử nghiệm; dùng custom domain khi đưa website vào sử dụng thật. Không CNAME tới r2.dev. Gắn domain cho bucket bằng chính mục Custom Domains.

## 4. Tạo Access Key cho R2

1. Quay về R2 Overview, tìm **Manage R2 API Tokens**, chọn tạo token tài khoản hoặc token người dùng theo quyền bạn có.
2. Đặt tên dễ nhớ, ví dụ `portfolio-media-storage`.
3. Chọn quyền **Object Read & Write**, giới hạn vào đúng hai bucket media ở bước 3. Không cần quyền admin toàn tài khoản.
4. Tạo token. Lưu **Access Key ID** và **Secret Access Key** vào password manager. Secret thường chỉ hiện lúc tạo.
5. Hai giá trị này dùng cho ứng dụng và Node media worker. Không dùng Global API Key và không nhầm chúng với API token dùng để deploy Worker.

## 5. Cấu hình CORS cho upload và video

Mở `portfolio-media-private → Settings → CORS Policy → Add/Edit`, tab JSON. Thay URL ví dụ bằng URL website thật lấy ở bước 2:

```json
[
  {
    "AllowedOrigins": ["https://portfolio.TEN-CUA-BAN.workers.dev", "http://127.0.0.1:3001"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

Với URL website hiện tại, có thể copy trực tiếp file `cloudflare/r2-private-cors.json` cho bucket private và `cloudflare/r2-public-cors.json` cho bucket public.

Save. CORS không làm bucket private thành public: trình duyệt vẫn cần URL ký tạm thời do API admin cấp.

Đặt CORS cho `portfolio-media-public` để HLS.js đọc playlist/segments và tua video:

```json
[
  {
    "AllowedOrigins": ["https://portfolio.TEN-CUA-BAN.workers.dev", "http://127.0.0.1:3001"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["Range"],
    "ExposeHeaders": ["Content-Length", "Content-Range", "Accept-Ranges", "ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

AllowedOrigins là URL website, không phải URL bucket. Không thêm dấu `/` cuối hoặc đường dẫn `/admin`. Khi thêm domain website mới, thêm đúng origin mới vào cả hai policy. Nếu thay CORS trên domain media đã có cache, purge cache hostname media theo tài liệu Cloudflare.

## 6. Điền cấu hình local và runtime

Mở `cloudflare.settings.json` ở gốc dự án, điền **thông tin không bí mật**. Tài khoản hiện tại dùng Worker `portfolio` với URL `https://portfolio.anhha2k2.workers.dev`:

```json
{
  "accountId": "ACCOUNT_ID_CUA_BAN",
  "workerName": "portfolio",
  "appUrl": "https://portfolio.TEN-CUA-BAN.workers.dev",
  "privateBucket": "portfolio-media-private",
  "publicBucket": "portfolio-media-public",
  "publicMediaUrl": "https://media.example.com"
}
```

`publicMediaUrl` dùng custom domain hoặc r2.dev đã lấy ở bước 3; không để URL ví dụ. File này có thể commit, không đưa Access Key hay password vào đây.

Tạo file môi trường riêng cho các lệnh Node và FFmpeg:

```powershell
New-Item -ItemType Directory -Force .local
Copy-Item cloudflare.env.example .local/cloudflare.env
```

Chỉ copy lần đầu, không ghi đè bản đã điền. Mở `.local/cloudflare.env`, điền URL TiDB database `portfolio` hiện có (có thể lấy lại trong `.local/production.env`), APP_URL, Account ID, hai key R2, tên bucket và public URL. Để `DATABASE_DRIVER=tidb`, `STORAGE_DRIVER=r2`, `MEDIA_WORKER_MODE=poll`.

Tạo WORKER_SECRET bằng lệnh sau rồi lưu kết quả vào file, không gửi lên chat:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Sau đó trên dashboard: **Compute → Workers & Pages → portfolio → Settings → Variables and Secrets → Add**. Chọn loại **Secret** cho đúng bốn tên:

| Tên Secret | Giá trị |
| --- | --- |
| DATABASE_URL | Chuỗi kết nối TiDB hiện có, database portfolio, TLS strict |
| R2_ACCESS_KEY_ID | Access Key ID từ bước 4 |
| R2_SECRET_ACCESS_KEY | Secret Access Key từ bước 4 |
| WORKER_SECRET | Chuỗi vừa tạo, trùng file local |

Save/Deploy changes. Không thêm ADMIN_PASSWORD lên Worker: tài khoản admin tạo từ máy quản trị. Cấu hình public và chế độ worker được đọc từ repository bởi `cloudflare.config.ts`; không cần nhập trùng trong dashboard vì lần deploy sau có thể ghi đè biến text ngoài config. Không đặt secrets trong NEXT_PUBLIC_*.

Kiểm tra file local đã điền:

```powershell
npm run with-env -- .local/cloudflare.env check:production
```

Lệnh này chỉ kiểm tra cấu trúc, không chứng minh key/quyền cloud hoạt động. Nếu lỗi tên biến nào, điền lại đúng biến đó. File `.local/cloudflare.env` và `.dev.vars` đã bị Git ignore.

## 7. Giữ dữ liệu hiện có và chuyển media sang R2

Database TiDB hiện đã có nội dung. Không seed, reset hoặc chạy db push trên database này. Thay đổi Prisma engine không cần migration schema mới. Nếu dùng DB hoàn toàn mới, chạy `npm run with-env -- .local/cloudflare.env db:migrate` trước.

Để bỏ hoàn toàn kho Vercel Blob, cần copy media cũ và đổi các đường dẫn đã lưu trong database; chỉ đổi STORAGE_DRIVER sẽ làm preview/upload cũ lỗi.

1. Backup TiDB bằng công cụ export/backup bạn đang dùng. Tạm ngưng sửa admin/upload trên website cũ, chờ jobs xong và dừng media worker.
2. Điền token private Blob cũ vào `LEGACY_BLOB_READ_WRITE_TOKEN` trong `.local/cloudflare.env`, chỉ phục vụ migration. Không đưa token cũ lên Cloudflare Worker.
3. Xem kế hoạch (chưa copy/chưa đổi DB):

```powershell
npm run with-env -- .local/cloudflare.env media:migrate-r2
```

4. Sau khi kiểm tra backup và bucket, thực hiện copy:

```powershell
npm run with-env -- .local/cloudflare.env media:migrate-r2 --apply
```

Script stream media, giữ nguồn/processed ở private, copy derivatives đã publish sang public, chỉ đổi tham chiếu DB sau khi copy xong. Snapshot đã xuất bản được thay URL, không tự xuất bản draft mới. Metadata trước thay đổi lưu dưới `.local/r2-migration-metadata-*.json`; đây không thay thế full backup TiDB. Tệp cũ không bị xóa. Nếu lỗi, dừng để kiểm tra; không xóa kho cũ.

Sau khi xác minh chuyển đổi, xóa giá trị token legacy khỏi file local. Cần redeploy hoặc gọi endpoint revalidate của website sau migration để loại cache chứa URL cũ.

## 8. Build và deploy bằng PowerShell

```powershell
Set-Location C:\laragon\www\Portfolio_media
npm run lint
npm run typecheck
npm test
npm run build:cloudflare
npx cf auth login
npm run deploy:cloudflare -- --dry-run
npm run deploy:cloudflare
```

Lệnh login mở trình duyệt: tự đăng nhập đúng tài khoản Cloudflare trong ảnh và cho CLI quyền deploy khi bạn đã đọc nội dung yêu cầu. Sau đó quay lại terminal. Lệnh cuối đưa mã portfolio lên Worker đã tạo, cùng cache R2/Durable Object được cấu hình; kiểm tra tài khoản/gói/hạn mức trên dashboard.

Nếu lần đầu deploy dừng vì cấu hình dashboard khác local, đọc diff trước. Cấu hình hiện giữ `previewUrls: false` và bật observability/logs; binding `ASSETS` cần được thêm để phục vụ website. Sau khi build production thành công và xác nhận diff chỉ gồm thay đổi mong muốn, có thể áp dụng bằng `npx cf deploy --prebuilt --force --mode production`. Không dùng `--force` mặc định cho những lần deploy sau; nó cũng có thể thay thế traffic split đang hoạt động. Trên máy này Node global còn thấp hơn yêu cầu, dùng `npx --yes --package=node@24.22.0 node node_modules/cf/bin/cf deploy --prebuilt --force --mode production` cho bước áp dụng lần đầu.

Mở URL workers.dev từ bước 2. Thấy portfolio thay Hello World là deploy web đã thành công. Chưa chuyển data R2 thì ảnh cũ vẫn có thể dùng URL Blob trong snapshot; đó chưa phải cutover media hoàn tất.

Nếu cần preview local bằng chính Workers runtime: copy `.dev.vars.example` sang `.dev.vars`, điền bốn secrets tương ứng, rồi chạy `npm run build:cloudflare:local` và `npm run preview:cloudflare`. Chế độ preview-local đặt APP_URL=http://127.0.0.1:3001 để kiểm thử đăng nhập đúng origin. Trước deploy thật luôn chạy lại `npm run build:cloudflare` (mode production). Không dùng output mode preview-local để deploy. Khi preview đã được chuẩn bị bởi Codex, file có thể đã tồn tại: điền lại key thật, không copy đè file đang có.

## 9. Bật xử lý ảnh/video và publish

Phương án hiện được chọn là [Google Cloud Run Jobs](cloud-run-jobs.md), thay Oracle theo yêu cầu chủ website. Giữ web/R2/TiDB; chỉ chuyển worker khi project, billing, job và dispatcher đã được kiểm tra. Worker local vẫn tiếp tục cho đến khi nghiệm thu. Bộ cài Oracle chỉ giữ làm tham khảo và chưa triển khai.

Đã chuẩn bị phương án Cloudflare Containers chạy riêng tại [cloudflare-media-worker.md](cloudflare-media-worker.md). Theo lựa chọn của chủ website, bản này giữ tắt và chưa triển khai dịch vụ trả phí. Worker local dưới đây tiếp tục là phương án đang dùng.

Worker website không chạy FFmpeg. Mặc định `poll` nghĩa là tác vụ lưu trong TiDB và một tiến trình Node riêng lấy ra xử lý. Không có tiến trình này thì upload xong sẽ ở trạng thái chờ và publish cũng chờ.

Cách bắt đầu đơn giản: chạy trên máy hiện tại, có FFmpeg/FFprobe trong PATH:

```powershell
ffmpeg -version
ffprobe -version
npm run with-env -- .local/cloudflare.env worker
```

Worker cũng chạy bảo trì session/rate-limit/upload hết hạn mỗi 5 phút trong lúc hoạt động; chế độ poll không cần cấu hình Cron riêng cho các việc này. Giữ terminal mở trong lúc upload/publish; máy phải có mạng và không sleep. Đây không phải dịch vụ luôn chạy. Khi muốn hoạt động liên tục, chạy container `Dockerfile.worker` trên máy chủ/container host và override command thành `npm run worker`; truyền env qua secret manager. Cloud Run Job vẫn là phương án nâng cao, không cần cho lần đầu; chỉ dùng chế độ cloud-run khi đã cấu hình dispatch đầy đủ.

Admin hiện có trong TiDB tiếp tục dùng được. Nếu là DB mới, điền ADMIN_EMAIL/ADMIN_PASSWORD mạnh trong file local rồi chạy:

```powershell
npm run with-env -- .local/cloudflare.env admin:create
```

Luồng chờ thành công: upload → QUEUED → PROCESSING → READY → bấm xuất bản → xuất hiện công khai. Test một ảnh và một video nhỏ trước video lớn. Tệp gốc chỉ ở private; video upload chia phần 8 MiB tới thẳng R2 bằng URL ký, web chỉ điều phối.

## 10. Gắn domain và tự deploy từ GitHub

Kết nối Git của Worker `portfolio` đã được lưu ngày 09/12/2026: repository `insofanhh/portfolio_media`, production branch `codex/cloudflare-deploy`, preview builds tắt. Cloudflare Builds đã có build token riêng; bốn runtime secrets tiếp tục được quản lý trong Worker Settings. Không cần chạy lại bước Connect ở dưới nếu dashboard vẫn hiển thị kết nối này.

Khi workers.dev hoạt động, mở Worker → Settings → Domains & Routes → Add → Custom Domain. Nhập domain/subdomain bạn muốn dùng và kiểm tra DNS Cloudflare chuẩn bị thêm. Không sửa các domain khác trong tài khoản. Chứng chỉ cần thời gian kích hoạt.

Sau khi domain Active: đổi appUrl trong cloudflare.settings.json, APP_URL trong file Node worker, thêm origin mới vào CORS hai bucket, deploy lại và restart FFmpeg worker. APP_URL sai gây lỗi 403 khi đăng nhập/lưu/upload. Nếu đổi hostname media, chạy lại migration URL sau khi kiểm tra backup để cập nhật snapshot.

Commit bản cập nhật và push nhánh lên GitHub trước khi kết nối (`git push -u origin codex/cloudflare-deploy` sau khi đã commit). Ngắt Git integration của dự án Vercel cũ nếu không muốn các lần push tiếp tục tạo deployment Vercel; việc ngắt Git không xóa media cũ cần cho migration. Kết nối Git sau khi CLI deploy đã qua: Worker → Settings → Build → Connect Git repository → GitHub → chọn `insofanhh/portfolio_media`. Chọn nhánh chứa bản chuyển đổi đã commit; lúc chuẩn bị là `codex/cloudflare-deploy`, chỉ chọn main khi thay đổi đã được đưa vào main.

| Thiết lập Builds | Giá trị |
| --- | --- |
| Root directory | Gốc repository `/` |
| Node version | `24.22.0`, khai báo trong `.node-version`; đặt thêm `NODE_VERSION=24.22.0` trong Build variables |
| Production branch | `codex/cloudflare-deploy` |
| Preview builds | Tắt; các nhánh khác chưa có tài nguyên staging riêng |
| Build command | `npm run lint && npm run typecheck && npm test && npm run build:cloudflare` |
| Deploy command | `npm run deploy:cloudflare -- --skip-build` |

Không dùng deploy command mặc định `wrangler deploy` cho cấu hình vinext/cf này. Runtime secrets ở Worker Settings không giống Build secrets; build hiện không prerender dữ liệu TiDB nên không cần đẩy database password vào build. Nếu bật prerender về sau phải cấu hình riêng. Không cho preview branch dùng database production để thử thao tác ghi.

`--skip-build` dùng output đã tạo bởi Build command, tránh build lần thứ hai. Mỗi lần push vào nhánh production, Cloudflare chạy lint, TypeScript và unit tests trước khi build/deploy. GitHub Actions vẫn kiểm tra integration riêng; Cloudflare Builds không đợi kết quả GitHub Actions.

Sau khi kết nối và xác minh một lần push tự tạo deployment thành công, quy trình cập nhật hằng ngày:

```powershell
Set-Location C:\laragon\www\Portfolio_media
git switch codex/cloudflare-deploy
# Sửa code, xem lại diff rồi chọn các file cần commit.
git diff
git add <cac-file-da-sua>
git commit -m "Mo ta thay doi"
git push
```

Xem tiến trình ở Worker `portfolio` → Deployments/Builds; kiểm tra đúng commit SHA và trạng thái thành công trước khi xem website. Không cần chạy CLI deploy cho những lần cập nhật theo luồng Git. Nếu build lỗi, xem log, sửa code rồi commit/push lại; bản production trước đó vẫn phục vụ. Không commit `.env`, `.local/`, `.dev.vars` hoặc credentials. Không chạy seed/reset/migrate database trong build tự động của dự án này.

Khi Cloudflare chạy đầy đủ và media không còn URL Blob, tắt Git auto-deploy của dự án Vercel cũ. Việc xóa deployment/store cũ là bước riêng sau backup và nghiệm thu, không nằm trong thay đổi mã nguồn này.

## Lỗi thường gặp

| Triệu chứng | Kiểm tra |
| --- | --- |
| Vẫn hiện Hello World | Đã chạy deploy:cloudflare chưa, đúng account/name/URL chưa |
| EBADENGINE / CLI không chạy | Node 24.22+; mở lại PowerShell |
| Missing secret / thiếu DATABASE_URL | Worker Settings → Variables and Secrets; nhập đúng tên và redeploy |
| 403 khi login/lưu | appUrl phải trùng origin trình duyệt đang truy cập |
| Upload lỗi CORS / Failed to fetch | Policy private cho PUT, origin đúng, key đủ quyền hai bucket |
| Ảnh hiện nhưng video HLS không phát | CORS GET/HEAD và Range trên public bucket; URL playlist/segments tồn tại |
| Media cũ lỗi preview | Chạy migration Blob/local → R2; không chỉ đổi biến môi trường |
| QUEUED mãi | FFmpeg worker poll chưa chạy, sai DB/key, máy sleep hoặc worker báo lỗi |
| 1102 khi đăng nhập/SSR | Kiểm tra CPU/memory Workers, chọn gói phù hợp; không giảm độ mạnh hash mật khẩu để né giới hạn |
| TiDB không kết nối | DATABASE_DRIVER=tidb, URL đúng database, cluster hoạt động và serverless driver dùng được |

Nguồn chính thức: [Next.js/vinext](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/), [migration](https://developers.cloudflare.com/workers/static-assets/migration-guides/vercel-to-workers/nextjs/), [R2 bắt đầu](https://developers.cloudflare.com/r2/get-started/), [public bucket](https://developers.cloudflare.com/r2/buckets/public-buckets/), [CORS](https://developers.cloudflare.com/r2/buckets/cors/), [URL ký](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [TiDB Prisma adapter](https://docs.pingcap.com/developer/serverless-driver-prisma-example/), [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
