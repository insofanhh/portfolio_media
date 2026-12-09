# Worker media trên Oracle Always Free

Code đã chuẩn bị cho Ubuntu ARM64/x64, Node 24.22.0, FFmpeg và systemd. Chưa có tài khoản/VM Oracle trong phiên thiết lập này nên **chưa triển khai, chưa kiểm thử systemd trên máy thật**. Website vẫn ở Cloudflare Workers, database ở TiDB, media ở R2. Worker local tiếp tục phục vụ cho đến khi chuyển đổi được nghiệm thu.

## 1. Tạo tài khoản Oracle

1. Truy cập [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/) và chọn đăng ký Free Tier.
2. Tự nhập thông tin đăng ký, xác thực email và thông tin xác minh thanh toán nếu Oracle yêu cầu. Không gửi thẻ, mật khẩu hoặc mã xác thực trong chat.
3. Chọn home region gần khu vực phục vụ và có Always Free capacity; region này ảnh hưởng nơi được tạo tài nguyên miễn phí. Kiểm tra lựa chọn trước khi xác nhận.
4. Không nâng Pay As You Go hoặc chọn tài nguyên có phí nếu mục tiêu là dùng Always Free. Khuyến mãi credit có thời hạn không đồng nghĩa miễn phí lâu dài.

## 2. Tạo máy chủ

Oracle Console → **Compute → Instances → Create instance**:

| Mục | Cấu hình ban đầu |
| --- | --- |
| Name | `portfolio-media-worker` |
| Image | Ubuntu 24.04 LTS, kiểm tra tương thích shape |
| Shape | `VM.Standard.A1.Flex`, kiểm tra nhãn Always Free eligible |
| CPU / RAM | 2 OCPUs / 12 GB, trừ phần đã cấp cho các máy khác trong tài khoản |
| Boot disk | 50 GB, trong tổng hạn mức Always Free của tài khoản |
| Networking | VCN/public subnet có Internet Gateway và public IP để SSH |
| SSH key | Tạo/download private key hoặc cung cấp public key của bạn |

Theo tài liệu kiểm tra ngày 09/12/2026, A1 Always Free tương đương tổng 2 OCPUs/12 GB RAM và 200 GB block storage; **Console/hạn mức tài khoản hiện tại là nơi phải kiểm tra trước khi Create**. Nếu hiện tính phí hoặc mất nhãn Always Free, dừng lại. Nếu hết capacity, đổi availability domain nếu có hoặc chờ; không tự chuyển sang shape trả phí. Không dùng máy E2.1.Micro 1 GB RAM để thay cho A1 trong tác vụ video này.

Chỉ mở inbound TCP 22 từ IP quản trị của bạn. Worker poll chỉ cần outbound tới TiDB HTTPS, R2 và website; không cần mở port 3000/8080/MySQL cho Internet. Đảm bảo DNS/NTP và outbound HTTPS hoạt động.

Giữ SSH private key ở thư mục riêng, không trong Git. Sau khi máy Running, ghi lại IP public, user SSH (Ubuntu thường là `ubuntu`) và đường dẫn private key. Trước lần SSH đầu, đối chiếu fingerprint host với thông tin đáng tin cậy từ Console; không tắt StrictHostKeyChecking để bỏ qua bước này.

## 3. Chuẩn bị release và secrets từ Windows

Các lệnh dưới là hướng dẫn cho bước triển khai sau khi có VM; thay HOST/KEY/SHA bằng giá trị thật, không chạy nguyên placeholder.

```powershell
cd C:\laragon\www\Portfolio_media
git rev-parse HEAD
git archive --format=tar.gz --output=.local/oracle-worker-release.tar.gz HEAD
ssh -i "C:\duong-dan\oracle.key" ubuntu@HOST
```

`git archive` chỉ đóng gói code đã commit; phải commit bản sửa worker trước. Không tar cả workspace hoặc upload `.local/` lên server.

Tạo file riêng `.local/oracle-worker.env` bằng cách chọn các biến runtime cần thiết từ `.local/cloudflare.env`, theo `deploy/oracle/worker.env.example`. Giữ `MEDIA_WORKER_MODE=poll`, `DATABASE_DRIVER=tidb`, `STORAGE_DRIVER=r2`. DATABASE_URL dùng TLS strict, WORKER_SECRET trùng website, tên bucket/APP_URL trùng production. Không mang ADMIN_PASSWORD, legacy Blob token, GCP service account hoặc Cloudflare deploy token sang VM.

File env dùng cú pháp dotenv/systemd EnvironmentFile: mỗi dòng KEY=value, quote giá trị khi cần; không dùng `export`, câu lệnh shell hay `$VARIABLE` để thay giá trị. Không commit file đã điền. Nếu nhập bằng editor trên Windows, lưu UTF-8 không BOM.

Copy release và script bootstrap bằng SCP:

```powershell
scp -i "C:\duong-dan\oracle.key" .local/oracle-worker-release.tar.gz ubuntu@HOST:/tmp/portfolio-media-release.tar.gz
scp -i "C:\duong-dan\oracle.key" deploy/oracle/bootstrap-ubuntu.sh ubuntu@HOST:/tmp/portfolio-media-bootstrap.sh
```

Trên VM, kiểm tra đúng hostname/OS rồi chuẩn bị runtime:

```bash
sudo bash /tmp/portfolio-media-bootstrap.sh
sudo install -d -m 755 /opt/portfolio-media/releases/SHA
sudo tar -xzf /tmp/portfolio-media-release.tar.gz -C /opt/portfolio-media/releases/SHA
```

Bootstrap tải Node từ nodejs.org, xác minh SHA256, cài FFmpeg; hỗ trợ A1 ARM64. Nó từ chối ghi đè Node khác đã cài tại `/usr/local/bin`. Kiểm tra trước khi cài trên máy đang chạy ứng dụng khác.

Tạo thư mục staging riêng của user SSH rồi chuyển env bằng SCP, không đặt secrets trong command line:

```powershell
ssh -i "C:\duong-dan\oracle.key" ubuntu@HOST "mkdir -p -m 700 .portfolio-deploy"
scp -i "C:\duong-dan\oracle.key" .local/oracle-worker.env ubuntu@HOST:.portfolio-deploy/worker.env
```

Trên VM:

```bash
chmod 700 "$HOME/.portfolio-deploy"
chmod 600 "$HOME/.portfolio-deploy/worker.env"
sudo install -o root -g root -m 600 "$HOME/.portfolio-deploy/worker.env" /etc/portfolio-media/worker.env
```

Sau khi xác nhận file đích tồn tại và quyền root/600, xóa đúng bản tạm `$HOME/.portfolio-deploy/worker.env`. Không paste secret vào terminal/chat hoặc lưu tại thư mục web public.

## 4. Cài service và chuyển khỏi local

```bash
sudo bash /opt/portfolio-media/releases/SHA/deploy/oracle/install-service.sh /opt/portfolio-media/releases/SHA
```

Installer cài dependencies từ lockfile, kiểm tra cấu trúc env mà không in secrets, cài unit và bật khởi động cùng máy. Nó **không start service**, và từ chối đổi release khi service đang chạy. Không seed/reset/migrate DB production trong bước này.

Trước khi start: chờ worker local xong job hiện tại rồi Ctrl+C. Không chạy nhiều phiên cùng lúc trong lần nghiệm thu. Sau đó:

```bash
sudo systemctl start portfolio-media-worker
sudo systemctl status portfolio-media-worker --no-pager
sudo journalctl -u portfolio-media-worker -n 50 --no-pager
```

Phải thấy `[worker] ready (poll)`. Upload một ảnh/video nhỏ, kiểm tra READY, xuất bản/gỡ xuất bản từ admin khi máy Windows không chạy worker. Bản gốc vẫn private, derivatives đã publish ở public. Không sửa mật khẩu hoặc credentials trong code để thử.

Service tự restart khi process lỗi và tự start sau reboot. Nó giới hạn 6 GB RAM, 256 tasks, không mở HTTP server; chỉ cho ghi cache/temp và state. Node poll khoảng 2 giây/lần nên DB có tải nền; theo dõi TiDB usage và kết nối. Đây không phải cam kết uptime: Oracle có thể thu hồi máy Always Free ít hoạt động; không tạo tải giả để né chính sách.

## 5. Cập nhật, theo dõi và rollback

Git push hiện chỉ tự deploy **website** lên Cloudflare. Worker Oracle cần release/update riêng; chưa thiết lập GitHub → SSH auto deploy vì chưa có VM/key và quyền truy cập. Không mở public webhook cập nhật code.

Khi cập nhật worker: đóng băng upload/publish tạm thời, chờ job hoàn tất, `sudo systemctl stop portfolio-media-worker`, upload/extract release mới vào thư mục SHA mới và chạy installer. Timeout dừng 3 giờ cho job FFmpeg đang chạy; không `kill -9` để cập nhật vội. Node nhận SIGTERM, chờ job hoàn tất rồi thoát. Nếu cần hủy thật, kiểm tra trạng thái/lease và chấp nhận job có thể phải retry.

Rollback: dừng service sau khi job xong, chạy installer với release SHA cũ còn giữ, start lại. Không xóa releases cũ trước nghiệm thu. Nếu VM mất, có thể dùng worker local với cùng config; lease có thể cần hết hạn trước khi nhận lại job. Không reset thủ công mọi trạng thái media.

Kiểm tra dung lượng với `df -h`, trạng thái bằng systemctl và log qua journalctl. Đừng in env hoặc dùng `systemctl show ... Environment` trong log/chụp màn hình. Thiết lập giới hạn journal trên máy theo chính sách vận hành; không lưu cả video vào GitHub artifacts.

## Tối ưu đã chuẩn bị cùng worker

- Browser multipart 8 MiB: tối đa 3 phần cùng lúc/mỗi tệp; 3 lần thử cho phần lỗi tạm thời, timeout 180 giây/phần, giữ các phần khác đã xong trong cùng lần upload. Hủy/lỗi cuối cùng dọn multipart sau khi các request đang chạy đã dừng. Không hứa resume qua reload/tab mới; cần chọn tệp lại.
- Worker upload derivatives: tối đa 2 tệp cùng lúc; publish copy R2 server-side tối đa 3 tệp cùng lúc. Chờ mọi thao tác đang chạy kết thúc trước khi dọn temp/đánh dấu lỗi, không tạo public snapshot nếu copy chưa hoàn tất.
- FFmpeg giới hạn threads để giảm RAM; không giảm resolution/CRF/chất lượng ảnh. Log phân biệt download, MP4, HLS và số tệp upload.
- Tốc độ thực tế phụ thuộc đường truyền, CPU/RAM Oracle, codec và số tệp. Chưa có benchmark trên Oracle trong phiên này.

Nguồn: [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm), [SSH vào instance](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/accessinginstance.htm), [R2 multipart](https://developers.cloudflare.com/r2/objects/upload-objects/).
