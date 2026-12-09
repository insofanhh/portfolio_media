# Kiểm tra bản triển khai local — 24/11/2026

## Chuyển mục tiêu deploy sang Cloudflare — 09/12/2026

- Chủ website chuyển lựa chọn worker từ Oracle sang Google Cloud Run Jobs vì đã có tài khoản billing. Chuẩn bị Dockerfile Node 24.22.0 chạy drain rồi thoát, Cloud Build/deploy script, secret files riêng, config bật/tắt và dispatcher Web Crypto RS256 thay google-auth-library. Config hiện enabled=false, chưa có Project ID/phiên GCP, chưa tạo tài nguyên hoặc đổi production khỏi poll. 19 tests/TypeScript/lint qua; tests kiểm tra chữ ký JWT bằng public key, endpoint Google cố định, target validation và thời gian chờ retry. Shell deploy guard đã được kiểm tra chặn khi chưa có opt-in. Chưa xác minh OAuth/IAM/Cloud Run thật.

- Đã chuẩn bị worker Cloudflare Containers ở trạng thái tắt theo yêu cầu, chưa provision dịch vụ trả phí. Người dùng chọn chuyển worker sang Oracle Always Free; chưa có tài khoản/VM/SSH nên chỉ có code Ubuntu/systemd và hướng dẫn tại oracle-media-worker.md, chưa nghiệm thu remote.
- Tối ưu upload browser tối đa 3 phần đồng thời/tệp, retry phần lỗi tạm thời, hủy và settle các request trước cleanup. Worker upload derivatives tối đa 2 tệp, publish server-side copy tối đa 3 tệp; giữ chất lượng encode. 16 tests qua (gồm concurrency/retry/cancel/failure cleanup), TypeScript và lint qua. Probe private R2 thật 16.8 MB/3 parts, có retry giả lập một phần, checksum và size khớp; đã xóa probe, không thay media portfolio. Worker FFmpeg giới hạn 2 threads đã encode/probe clip 360×640/2 giây thành công. Docker image/systemd Oracle chưa chạy vì máy này chưa có Docker và chưa có VM.

- Đã kết nối Workers Builds với GitHub `insofanhh/portfolio_media`, nhánh production `codex/cloudflare-deploy`, preview builds tắt. Push commit `38b0dde` đã tạo build từ `push_event`; build đầu phát hiện unit tests gián tiếp khởi tạo DB khi không có DATABASE_URL. Đã tách tính kích thước video, kiểm tra upload và HttpError khỏi module DB; 8 unit tests qua khi DATABASE_URL rỗng và không nạp file .env.
- Đã xác minh luồng Git hoàn chỉnh: push commit `3a7c580` tự tạo build `7631412f-05a3-4205-b563-65f86558bafd`, chạy lint/TypeScript/8 tests/build và deploy thành công. Version `266d5306-3af0-40bb-a7c3-4320b24b6148` nhận 100% traffic. GitHub Actions của cùng commit cũng thành công. HTTP production sau deploy: homepage, /work, chi tiết dự án, CSS, login, API quản trị có session và logout đều 200; API chưa đăng nhập 401. Session kiểm thử đã logout. Secrets không được thêm vào build environment; không thay đổi DB schema/nội dung portfolio trong quá trình thiết lập Git Builds.

- Đã cấu hình vinext/Workers, Prisma JS compiler + TiDB HTTPS adapter, hai R2 bucket và upload trực tiếp multipart 8 MiB. Đã bỏ @vercel/blob, route Blob và cấu hình deploy Vercel. Có hướng dẫn dashboard/CLI chi tiết tại cloudflare-first-deploy.md và migration dry-run mặc định để bảo toàn snapshot đã publish.
- ESLint, TypeScript (tsconfig.cloudflare.json), 8 unit tests và Node production build qua; npm audit không phát hiện lỗ hổng tại thời điểm kiểm tra. Driver local MySQL chuyển sang MariaDB adapter; integration local đã qua auth/session/CSRF, upload/encode ảnh/video/HLS, publish/draft isolation, range, archive/restore và contact.
- Workers build và built Worker preview (workerd) đã chạy được với TiDB thật qua HTTPS: homepage, điều hướng chi tiết dự án, tab hậu trường và trang login. Kiểm tra API trên built Worker: unauthenticated upload 401, wrong origin 403, login 200, authenticated projects 200, upload session không tồn tại 404, logout 200. Session kiểm thử đã logout. Truy vấn JSON/bigint/date và transaction đọc TiDB đã qua. Đã xử lý compiler WASM cần bundle và decoder JSON của TiDB adapter.
- Đã xác thực Cloudflare CLI và deploy Worker `portfolio` ngày 09/12/2026, version `b1871a71-4d47-4331-a339-0d40a41738d2`, tại https://portfolio.anhha2k2.workers.dev. Giữ preview URLs tắt và observability/logs bật theo dashboard. Đã provision bucket cache riêng `portfolio-response-store-cache-bodies` và Durable Object `CacheMetadata`.
- Kiểm tra HTTP trực tiếp trên Workers production: trang chủ, /work, /about, chi tiết dự án, trang login và static CSS trả 200; API projects chưa đăng nhập trả 401; đăng nhập bằng admin hiện có, API projects có session, dashboard admin và logout đều trả 200. Session kiểm thử đã logout; không thay đổi mật khẩu admin.
- R2 credentials thật đã qua HeadBucket và ghi/đọc/xóa probe; CORS private PUT preflight 204 và public Range GET 206 đã được kiểm tra với origin website. Chưa kiểm thử toàn bộ multipart/upload/encode/publish với R2 thật và chưa chạy migration media production. Snapshot vẫn có thể dùng URL Blob cho đến cutover. FFmpeg worker cần chạy riêng. Vercel project/store đang tồn tại chưa bị xóa hay tắt bởi thay đổi mã nguồn này.

## Kiểm tra ban đầu — 24/11/2026

Môi trường: Windows, Node 24.20.0, Next 16.4.6 Webpack, Prisma 6.19.3, MySQL 8.0.30 riêng cổng 3307, local storage và FFmpeg.

- Production build thành công, gồm kiểm tra TypeScript và prerender các trang công khai.
- ESLint sạch; 7 unit tests qua; npm audit không tìm thấy lỗ hổng tại thời điểm kiểm tra.
- Integration chạy trên cả dev và production local: auth/session/CSRF, từ chối upload sai định dạng/dung lượng, stream upload, encode ảnh/video, bảo vệ media nháp, publish snapshot, sửa nháp không lộ, range 206/416, HLS video 61 giây và segment, unpublish, bảo vệ media đang dùng, thùng rác/restore, archive/restore project, contact persistence/honeypot/rate limit và logout.
- Kiểm tra trình duyệt thực tế: homepage, video phát được (`readyState=4`), tab hậu trường ảnh/video, modal vừa khung và dọn player khi đóng, Escape và trả focus về thumbnail, gallery bằng nút/thumbnail/phím mũi tên, giữ slide khi resize, login/dashboard/thư viện/cài đặt admin.
- Viewport mobile 390 × 844 và 320 × 740: không tràn ngang trang chủ; trang chi tiết media ở màn đầu, thông tin ở màn tiếp theo. Desktop chia 50/50. Ảnh kiểm tra không bị lỗi tải, trang chủ không tải nguồn video trước thao tác phát.

Ảnh giao diện: [trang chủ](screenshots/home-desktop.jpg), [chi tiết desktop](screenshots/project-desktop.jpg), [chi tiết mobile](screenshots/project-mobile.jpg).

Chưa kiểm thử: tài khoản Blob/TiDB/Cloud Run/Vercel thật, CI trên GitHub, Docker build trên máy này, Safari/iOS thật, video HDR thực tế, tải đồng thời production, Core Web Vitals và hóa đơn cloud. Các mục này cần nghiệm thu staging theo deployment.md. Hình/video hiện là dữ liệu minh họa.

## Cập nhật 25/11/2026 — phát video trong film slider

Slider trang chủ và danh sách video giờ tự phát thẻ giữa khi đủ 50% trong viewport (muted, loop, playsInline), hoặc bấm Play. Nút phát/dừng và âm thanh tách khỏi link chi tiết. Kiểm tra bằng browser: `paused=false`, `currentTime` tăng, bật tiếng, chuyển thẻ chỉ còn một video, nguồn chưa được gán khi slider nằm ngoài viewport lúc tải trang, dừng ngoài vùng xem và khi mở modal, giữ Pause thủ công sau khi cuộn trở lại. Mobile 390 × 844 và 320 × 740 không tràn ngang và hai nút điều khiển không chồng nhau. ESLint, TypeScript và production build được kiểm tra lại. Cần kiểm thử bổ sung autoplay policy/reduced motion/Data Saver trên trình duyệt thực tế và luồng HLS dài trong slider; các demo dùng MP4.

## Cập nhật 25/11/2026 — production và migration Linux

TiDB strict TLS và hai migrations đã chạy thành công; 5 dự án, 10 media, 38 variants và admin đã được copy vào database `portfolio`. Snapshot dùng public Blob; video range HTTP 206, ảnh HTTP 200, original private không xác thực HTTP 403. Production Vercel dùng Node 24, function region `sin1`.

GitHub Actions phát hiện migration `202611240002_job_payload` dùng tên bảng `processingjob`, khác `ProcessingJob` trong migration khởi tạo; MySQL Linux phân biệt viết hoa nên lỗi 1146. Đã sửa đúng casing. Trên hai database local/production đã áp dụng bản cũ, đã xác minh `payload` tồn tại, kiểu JSON, nullable, migration hoàn tất và checksum đúng bản cũ trước khi đồng bộ checksum với SQL đã sửa. Không chạy lại ALTER, không thay đổi dữ liệu hoặc schema trên các DB đó. Những DB cài mới dùng tên bảng đúng ngay từ đầu.

## Cập nhật 29/11/2026 — lớp hiển thị film/photo slider

Đối chiếu video `ScreenRecording_11-25-2026 20-56-13_1.mp4`: shade của film card mất khi video bắt đầu phát và chữ bộ ảnh mờ khi đổi panel. Đã làm phẳng nội dung bên trong thẻ phối cảnh, giữ một shade độc lập phía trên poster/video và dưới chữ; bỏ fade-in của chữ và backdrop blur lồng trên nội dung chuyển động. Poster, thumbnail nền và nguồn responsive của bộ ảnh không bị thay lại khi đổi lựa chọn. Quy tắc `[hidden]` toàn cục đã tồn tại và được xác minh vẫn ẩn CTA của panel đóng.

ESLint, TypeScript và `next build --webpack` thành công. Kiểm tra trình duyệt Chromium local: autoplay (`readyState=4`, `paused=false`, `currentTime` tăng), Play/Pause, phím mũi tên, vòng cuối → đầu, một video được mount, 5 thẻ desktop 1440px; panel ảnh đổi bằng click/phím, chỉ một thông tin/CTA hiện, không tràn ngang ở 390px và 320px. Các screenshot kiểm tra nằm trong `.local/nov29-slider-review/` (ignored). Chưa xác minh trên Safari/iPhone thật; viewport Chromium không mô phỏng bộ compositing của WebKit.
