# Hậu trường

- `/admin/backstage`: upload ảnh/video độc lập, sửa tiêu đề, văn bản thay thế, caption, thứ tự và trạng thái hiển thị. Bật hiển thị mặc định; worker tự xuất bản sau khi tối ưu.
- `/backstage`: masonry tổng hợp hậu trường từ snapshot của các dự án đã xuất bản và các mục độc lập đã xử lý/xuất bản. Media trùng ID chỉ hiển thị một lần, giữ liên kết tới mọi dự án liên quan. Có bộ lọc ảnh/video.
- Trang chủ giữ bố cục preview ba media, kết hợp cả hai nguồn. “Khám phá hậu trường” và menu Hậu trường dẫn tới `/backstage`.
- Modal dùng chung cho trang chủ, trang tổng hợp, chi tiết dự án và thư viện admin; hỗ trợ ảnh/video, điều hướng, Escape, khóa focus và trả focus. Link tới dự án chỉ được tạo từ nguồn thực sự liên quan.

## Dữ liệu và xuất bản

Migration `202612110001_standalone_backstage` thêm bảng `BackstageMedia` và job `PUBLISH_BACKSTAGE` ở cuối enum hiện có. File nguồn vẫn riêng tư; chỉ bản tối ưu được sao chép sang R2 public. HLS được sao chép cả playlist và segment, giữ nguyên đường dẫn tương đối.

Upload độc lập tạo Media và BackstageMedia trong cùng thao tác ghi. `PROCESS_MEDIA` thành công sẽ tạo job xuất bản nếu mục đang bật hiển thị. Mỗi lần lưu tăng revision; job cũ không được ghi đè revision mới. Lưu nội dung khi media đã sẵn sàng chỉ xuất bản lại, không encode lại.

Ẩn hoặc xóa mục làm mất mục đó khỏi truy vấn công khai. Nếu cùng media vẫn thuộc dự án, phần dự án vẫn xuất hiện theo snapshot của dự án đó. Xóa mục độc lập không xóa media dùng ở dự án/profile; media không còn được dùng sẽ vào thùng rác của thư viện trong 7 ngày. R2 public có thể tiếp tục phục vụ URL đã biết cho tới khi media được dọn; “ẩn” là ẩn trên website, không phải cơ chế thu hồi đường dẫn CDN.

Media được pin bởi mục Hậu trường, kể cả mục đang ẩn. Thư viện không xóa trực tiếp media đó; hãy xóa mục trong Hậu trường trước. Worker gỡ/xóa dự án cũng giữ media còn được pin ở Hậu trường.

## Triển khai

1. `npm run db:migrate` với môi trường production (giữ credentials trong file local/secret).
2. Build và cập nhật image Cloud Run Job bằng `Dockerfile.worker`; giữ nguyên runtime identity, secrets và cấu hình tài nguyên hiện tại.
3. Git push để Cloudflare tự build/deploy frontend/API.

Không triển khai API mới trước worker mới vì job xuất bản hậu trường cần handler tương ứng. Chạy `npm run test:backstage` với web và worker local để kiểm tra upload ảnh/video, xuất bản tự động, quyền truy cập, revision, ẩn/xóa và bảo vệ media dùng chung. Script chặn database hoặc APP_URL ngoài loopback.
