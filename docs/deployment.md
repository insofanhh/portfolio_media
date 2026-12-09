# Triển khai Cloudflare

Từ 09/12/2026, mục tiêu deploy là Cloudflare Workers + vinext, TiDB và hai bucket R2. Cấu hình Vercel/Blob đã được gỡ khỏi ứng dụng.

Làm theo [hướng dẫn deploy lần đầu](cloudflare-first-deploy.md): vị trí menu dashboard, tạo Worker, bật R2, key/CORS, secrets, migration dữ liệu hiện có, build/deploy, FFmpeg worker, domain và Git builds.

Không cần chạy lại vinext init. Tài liệu thiết kế cũ có thể nhắc kiến trúc ban đầu; hướng dẫn Cloudflare là nguồn cấu hình triển khai hiện tại. [Google Cloud setup](google-cloud-setup.md) chỉ còn là phương án nâng cao cho Cloud Run Job; mặc định sử dụng MEDIA_WORKER_MODE=poll. Biến R2 được mô tả trong cloudflare.env.example.
