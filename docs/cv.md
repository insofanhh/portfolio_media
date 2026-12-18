# CV media

Nút **Tải CV** trên navigation tải PDF A4 từ nội dung đã lưu. Trang `/cv` cho phép xem CV trên web và tải cùng file PDF. Font Be Vietnam Pro được nhúng vào PDF, hỗ trợ tiếng Việt, chọn/copy chữ và liên kết portfolio/dự án. Font được lưu cùng ứng dụng theo giấy phép OFL.

## Cập nhật nội dung

Vào **Admin → Cài đặt website → CV & hồ sơ ứng tuyển**:

1. Điền chức danh và tóm tắt riêng cho CV, hoặc để trống để dùng chức danh và giới thiệu ngắn hiện có.
2. Thêm kinh nghiệm, học vấn, chứng chỉ; đưa mục gần nhất lên đầu. Mỗi dòng mô tả là một ý, ưu tiên vai trò thực tế, sản phẩm đã bàn giao và kết quả có thể xác nhận.
3. Bổ sung ngoại ngữ và thành tích nếu có. Mục trống được ẩn, không sinh dữ liệu giả.
4. Chọn tối đa 4 dự án đã xuất bản và sắp thứ tự. Không chọn dự án sẽ tự lấy 3 tác phẩm đầu theo thứ tự portfolio, bỏ qua tác phẩm minh họa. Tắt lựa chọn đưa dự án vào CV để ẩn cả nhóm.
5. Họ tên, email, điện thoại, khu vực, kỹ năng, thiết bị và ứng dụng dùng dữ liệu từ các mục phía trên. Ngày sinh chỉ xuất hiện trong CV khi bật lựa chọn tương ứng.
6. Bấm **Tải PDF bản đang sửa** để kiểm tra trước khi lưu. Bấm **Lưu thay đổi** để cập nhật file cho khách truy cập. **Xem CV đã lưu** mở dữ liệu đang công khai.

CV tự ngắt trang khi nội dung dài. Nên giữ mô tả ngắn và chọn dự án sát vị trí ứng tuyển. Nội dung đã lưu trong nhóm CV là nội dung công khai.

## Cấu trúc và vận hành

- Bố cục: chân dung tròn bên trái phần giới thiệu, liên hệ bằng icon; học vấn/chứng chỉ hai cột; kinh nghiệm dạng timeline; kỹ năng và công cụ dạng thẻ. Mỗi mục nằm trong một panel kính mờ có viền sáng.
- Trang web dùng backdrop blur trên nền chuyển màu; PDF mô phỏng kính bằng nền ambient và panel bán trong suốt, giữ text/icon dạng vector. Ảnh chân dung lấy từ ảnh profile hiện có, crop tròn theo điểm lấy nét.
- Nội dung dài tự ngắt trang, kể cả học vấn/chứng chỉ hai cột. Mục thiếu dữ liệu được ẩn.
- Hướng nội dung tham khảo [MIT CAPD: Resumes](https://capd.mit.edu/resources/resumes/) và [Portfolios](https://capd.mit.edu/channels/portfolios/): mô tả đóng góp/kết quả thực tế và liên kết tác phẩm.
- PDF được tạo trong trình duyệt bằng `pdf-lib` và fontkit. Thư viện và font chỉ tải khi người xem bấm tải, không dùng dịch vụ tạo PDF trả phí.
- `/api/cv` chỉ trả nội dung công khai đã chuẩn bị cho CV, không trả toàn bộ cài đặt hoặc media. Chỉ dự án đã xuất bản và không phải demo được đưa vào file.
- CV lưu trong JSON SiteSettings hiện có, không cần migration. Tab admin cũ thiếu trường CV sẽ giữ nội dung CV đã lưu.
- Kiểm tra: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build:cloudflare`. Kiểm tra lưu/đọc PDF thực tế bằng `npx tsx scripts/smoke-cv.ts` (chỉ cho DB/app local).
