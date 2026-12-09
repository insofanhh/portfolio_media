# Media worker trên Cloudflare Containers — bản chuẩn bị

Trạng thái ngày 09/12/2026: chỉ chuẩn bị code theo yêu cầu của chủ website. Chưa nâng gói, chưa tạo container, chưa đưa credentials lên một dịch vụ mới và chưa thay thế worker local. Website `portfolio` vẫn dùng cấu hình `MEDIA_WORKER_MODE=poll` hiện có.

## Thành phần

- `Dockerfile.cloudflare-worker`: Node 24.22.0, FFmpeg, Prisma, tiến trình Node poll liên tục; chạy dưới user `node`.
- `cloudflare/media-worker/`: Worker điều khiển riêng `portfolio-media-worker` và Container `portfolio-media-processor`, độc lập với website/vinext.
- Một Durable Object tên cố định `processor` khởi động một container `standard-2`. Cron mỗi phút và Durable Object alarm kiểm tra/khởi động lại khi process dừng. Tác vụ đang chạy vẫn dùng lease/retry trong TiDB hiện có.
- Container đọc TiDB và R2 trực tiếp, xử lý tuần tự; không mở HTTP server trong container. Worker điều khiển chỉ có `/status` (GET) và `/wake` (POST), đều yêu cầu Bearer `WORKER_SECRET`. Cờ `running` chỉ cho biết container đã được yêu cầu khởi động, không thay thế kiểm tra job/FFmpeg thực tế.
- Bốn secrets phải được khai báo riêng trên Worker điều khiển mới; lấy từ file môi trường riêng trên máy. Không nhúng secrets vào Docker build arguments, image, repository hay log.
- Docker build context đã bỏ `.env*`, `.dev.vars*`, `.local`, `.git`, `.cloudflare` và output build. Dockerfile chỉ COPY package/Prisma/source worker cần thiết.

Đây là dịch vụ **chạy liên tục**, không tự sleep khi hết việc: cron/alarm tiếp tục gia hạn thời gian hoạt động. Không tự bật cấu hình này để thử nghiệm nếu chưa duyệt chi phí. Cloudflare Containers có thể khởi động lại hoặc gián đoạn; lease/retry cung cấp phục hồi, không bảo đảm exactly-once. Thay đổi/deploy container khi có job đang xử lý có thể khiến job chạy lại.

## Chi phí và tài nguyên cần duyệt trước

Containers cần Workers Paid ($5/tháng tại thời điểm tra cứu), cộng tài nguyên vượt phần được bao gồm, mạng và các phí Workers/Durable Objects/R2/TiDB liên quan. `standard-2` có 1 vCPU, 6 GiB RAM, 12 GB disk; RAM/disk được tính theo phần cấp phát trong thời gian container hoạt động. Chạy 24/7 có phí kể cả khi không có job. Không có hard cap hóa đơn trong code này. Thiết lập cảnh báo billing trước khi bật.

Mức disk hữu hạn: một video nặng có nhiều bản MP4/HLS có thể vượt 12 GB; tăng loại máy hoặc giảm giới hạn đầu vào sau đo đạc thực tế. Code giới hạn FFmpeg về 2 threads để giảm áp lực RAM; đây không bảo đảm xử lý mọi video. Container lưu dữ liệu tạm trên disk; bản gốc và kết quả cần giữ nằm ở R2/TiDB.

Nguồn: [Cloudflare Containers](https://developers.cloudflare.com/containers/), [giá](https://developers.cloudflare.com/containers/platform/pricing/), [giới hạn](https://developers.cloudflare.com/containers/platform/limits/), [deploy bằng Workers Builds](https://developers.cloudflare.com/containers/guides/deploy/).

## Kiểm tra code khi chưa kích hoạt

Từ gốc repository, dùng Node 24.22+:

```powershell
npm run typecheck
npm test
npm run build:media:cloudflare
```

Build container cần Docker engine hỗ trợ `linux/amd64`. Máy hiện tại chưa có Docker: bundling Worker điều khiển đã qua, nhưng full Docker image build chưa kiểm tra. Build không deploy và không kết nối database. Không dùng secrets production để thử unit tests.

`npm run deploy:media:cloudflare` chặn ngay trước build/deploy nếu `settings.json` vẫn `enabled: false` hoặc thiếu `ALLOW_PAID_MEDIA_DEPLOY=1`. Cấu hình mặc định giữ tắt cả hai. Không chạy `cf deploy` trực tiếp để bỏ qua bước kiểm tra này. Website hiện tại và Git Builds của website không tham chiếu cấu hình container mới, nên push code chuẩn bị không tự provision container.

## Khi được phép kích hoạt sau này

1. Chủ tài khoản duyệt Workers Paid, chi phí chạy liên tục và cảnh báo billing. Kiểm tra media cũ từ Blob đã chuyển sang R2 trước khi chạy hàng đợi cần những tệp đó. Không reset/seed DB production.
2. Build/test Docker image bằng credentials và DB/bucket staging riêng, kiểm tra FFmpeg/FFprobe, ảnh, video MOV/HDR, HLS, R2 upload, publish và phục hồi process dừng. Máy local cần Docker; Workers Builds có môi trường build Docker theo tài liệu Cloudflare.
3. Chỉ sau khi được phép: đổi `cloudflare/media-worker/settings.json` thành `enabled: true`, giữ `instance: standard-2` cho lần đầu.
4. Chuẩn bị Worker điều khiển `portfolio-media-worker` và bốn runtime secrets: DATABASE_URL, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, WORKER_SECRET. Dùng cùng TiDB/R2/secret revalidation với website; không đưa ADMIN_PASSWORD hoặc legacy Blob token vào service. Giá trị do config nạp là APP_URL, tên bucket, Account ID và public media URL hiện có.
5. Có Docker local: đặt `$env:ALLOW_PAID_MEDIA_DEPLOY = "1"`, chạy `npm run deploy:media:cloudflare` từ gốc repository. Lệnh chỉ deploy Worker điều khiển mới, không deploy lại website. Cần xử lý secrets lần deploy đầu bằng dashboard/CLI, không dùng credentials placeholder. Không paste toàn bộ `.local/cloudflare.env` vào build variables.
6. Nếu dùng Workers Builds cho service mới: kết nối cùng repo/nhánh đã chứa code, root `/`; Node 24.22.0; Build command `npm run typecheck && npm test`; Deploy command `npm run deploy:media:cloudflare`; build variable `ALLOW_PAID_MEDIA_DEPLOY=1`. Tắt preview builds. Cấu hình này là một kết nối riêng với Worker `portfolio-media-worker`; không sửa deploy command của Worker website `portfolio`. Root `/` cần thiết để Docker COPY package, Prisma và worker source.
7. Chờ provision; theo dõi Containers/Observability. Cron có thể mất thời gian mới kích hoạt. Gọi `/wake` có xác thực nếu cần; không đưa WORKER_SECRET vào URL hoặc commit lệnh chứa giá trị thật. Kiểm tra `/status` chỉ có xác thực, process logs có `[worker] ready (poll)` và job probe staging hoàn thành. Không dùng ảnh/video production làm dữ liệu xóa thử.
8. Khi service khỏe, để worker local hoàn tất job rồi nhấn Ctrl+C, không chạy hai bản khác revision dài hạn. Kiểm tra upload mới, xử lý READY, publish và gỡ publish thực tế khi máy local đã tắt. Chỉ lúc đó mới coi cutover hoàn tất.

## Dừng và rollback

Đổi `enabled: false`, bỏ `ALLOW_PAID_MEDIA_DEPLOY` khỏi build variables để chặn các lần deploy ngoài ý muốn. Việc sửa file **không tự dừng** container đã deploy: cần rollout cấu hình tắt đã được duyệt hoặc dừng/xóa container/Worker trên dashboard; xác nhận không còn instance hoạt động và alarm/cron bị tắt. Có thể có độ trễ cron/rollout. Inactivity timeout 3 phút là lớp dự phòng khi controller không tiếp tục gia hạn, không phải công tắc billing tức thời. Không xóa bucket media/TiDB để dừng tính phí container.

Giữ worker local dự phòng; sau khi remote dừng và lease hết hạn, chạy lại lệnh local quen thuộc. Job có thể chạy lại sau lỗi, theo giới hạn attempts hiện có; xem log trước khi bấm retry. Không sửa hàng loạt trạng thái READY/FAILED trực tiếp trong DB.

## Thời gian xử lý trong phiên 09/12

Video Victory khoảng 358 MB đã gặp lỗi FFmpeg `Cannot allocate memory` ở lần chạy trước, rồi tự retry. Lần tiếp theo tạo MP4, poster và 3 mức HLS rồi upload các tệp lên R2; UI chỉ chuyển READY sau khi toàn bộ file đã upload và transaction lưu variants hoàn tất. Vì thế nhãn Đang xử lý bao gồm cả thời gian encode và upload.

Bản code chuẩn bị bổ sung log các giai đoạn download/MP4/HLS và số file upload, đồng thời giới hạn threads. Worker PowerShell đang chạy vẫn dùng module đã nạp trước đó; áp dụng thay đổi sau khi job hiện tại xong và khởi động lại worker.
