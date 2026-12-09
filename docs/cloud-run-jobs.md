# Google Cloud Run Jobs cho worker media

Phương án được chọn thay Oracle. Upload website vẫn đi trực tiếp tới R2, web/admin ở Cloudflare, TiDB giữ nguyên. Job chạy khi có upload/xuất bản/gỡ xuất bản, lấy hàng đợi trong DB rồi thoát; không dùng dịch vụ poll 24/7 trên Cloud Run.

Đã provision và kiểm thử trong project **`toigibando`**, vùng **`asia-southeast1`**. Job `portfolio-media-worker` dùng runtime identity riêng và bốn secrets trong Secret Manager; website dùng dispatcher chỉ có quyền gọi Job. `cloud-run.settings.json` bật dispatch Cloud Run. Cloud Build đã build image; bài `--verify` đã qua TiDB, FFmpeg/FFprobe/Sharp, private R2 checksum, public R2 copy/HTTP và cleanup. Xem kết quả nghiệm thu trong `verification.md`.

## 1. Project và billing

Mở [Console](https://console.cloud.google.com/), chọn project trên thanh trên cùng và lấy **Project ID**. Thẻ đã gắn với billing account không đồng nghĩa mọi project đã liên kết billing: kiểm tra Billing của đúng project.

Cloud Run có free tier, nhưng không cam kết hóa đơn 0 đồng. Cloud Build, Artifact Registry, Secret Manager, Scheduler và outbound GCP → R2 có phí riêng. Thiết lập budget/alerts; alerts không tự chặn chi tiêu. Job có mức tính phí tối thiểu mỗi lần thực thi, nên không dùng Job để poll liên tục.

## 2. Chuẩn bị Cloud Shell

Cloud Shell đã có gcloud/Docker; không cần cài Docker trên máy Windows. Tự đăng nhập, kiểm tra account/project trước khi tạo tài nguyên:

```bash
gcloud auth list
gcloud config set project YOUR_PROJECT_ID
gcloud config get-value project
gcloud billing projects describe YOUR_PROJECT_ID
git clone --branch codex/cloudflare-deploy https://github.com/insofanhh/portfolio_media.git
cd portfolio_media
```

## 3. API, registry và identity riêng

Sau khi xác nhận đúng project và chi phí:

```bash
TASK_PROJECT_ID="YOUR_PROJECT_ID"
TASK_REGION="asia-southeast1"
gcloud services enable run.googleapis.com artifactregistry.googleapis.com cloudbuild.googleapis.com secretmanager.googleapis.com --project="$TASK_PROJECT_ID"
gcloud artifacts repositories create portfolio-media --repository-format=docker --location="$TASK_REGION" --project="$TASK_PROJECT_ID"
gcloud iam service-accounts create portfolio-media-runtime --display-name="Portfolio media runtime" --project="$TASK_PROJECT_ID"
gcloud iam service-accounts create portfolio-media-dispatcher --display-name="Portfolio website job dispatcher" --project="$TASK_PROJECT_ID"
gcloud iam service-accounts create portfolio-media-builder --display-name="Portfolio media image builder" --project="$TASK_PROJECT_ID"
gcloud storage buckets create "gs://${TASK_PROJECT_ID}-portfolio-build-source" --location="$TASK_REGION" --uniform-bucket-level-access --public-access-prevention --project="$TASK_PROJECT_ID"
gcloud artifacts repositories add-iam-policy-binding portfolio-media --location="$TASK_REGION" --project="$TASK_PROJECT_ID" --member="serviceAccount:portfolio-media-builder@${TASK_PROJECT_ID}.iam.gserviceaccount.com" --role=roles/artifactregistry.writer
gcloud storage buckets add-iam-policy-binding "gs://${TASK_PROJECT_ID}-portfolio-build-source" --member="serviceAccount:portfolio-media-builder@${TASK_PROJECT_ID}.iam.gserviceaccount.com" --role=roles/storage.objectViewer
gcloud projects add-iam-policy-binding "$TASK_PROJECT_ID" --member="serviceAccount:portfolio-media-builder@${TASK_PROJECT_ID}.iam.gserviceaccount.com" --role=roles/logging.logWriter --condition=None
```

Nếu tài nguyên đã có, đọc cấu hình trước; không xóa/recreate. Script build dùng builder account riêng, quyền ghi registry/log và đọc source bucket như trên; không cấp Owner/Editor để né lỗi. Người deploy cần quyền build/deploy/actAs các account liên quan; dispatcher chỉ gọi job.

## 4. Runtime và secrets

Trên Windows chạy `npm run prepare:worker:gcp`. Lệnh tạo `.local/gcp-runtime.yaml` (không chứa secrets) và bốn tệp riêng trong `.local/gcp-secrets/`. Không upload toàn bộ `.local/cloudflare.env` vì có thể chứa admin/legacy token.

Upload đúng các file đã chuẩn bị vào thư mục cùng tên của Cloud Shell; giữ file secrets mode 600. Không commit hoặc paste vào chat. `.gcloudignore` và `.dockerignore` loại secrets/cache khỏi source/image build.

```bash
for task_secret in portfolio-database-url portfolio-r2-access-key portfolio-r2-secret-key portfolio-worker-secret; do
  gcloud secrets create "$task_secret" --replication-policy=automatic --project="$TASK_PROJECT_ID"
  gcloud secrets versions add "$task_secret" --data-file=".local/gcp-secrets/${task_secret}.txt" --project="$TASK_PROJECT_ID"
  gcloud secrets add-iam-policy-binding "$task_secret" --member="serviceAccount:portfolio-media-runtime@${TASK_PROJECT_ID}.iam.gserviceaccount.com" --role=roles/secretmanager.secretAccessor --project="$TASK_PROJECT_ID"
done
```

Nếu secret đã tồn tại, bỏ bước create và chọn/version có chủ đích. Không in giá trị bằng secret access ra terminal/log. Runtime account chỉ đọc bốn secrets này, không cần private key GCP.

## 5. Build và deploy job

```bash
export ALLOW_GCP_DEPLOY=1
bash deploy/gcp/deploy-job.sh "$TASK_PROJECT_ID" "$TASK_REGION"
```

Script kiểm tra target/prerequisites, Cloud Build dùng Dockerfile.worker rồi deploy `portfolio-media-worker`: 2 vCPU, 8 GiB RAM, 1 task, parallelism 1, timeout 6h, platform retry 1. Image tag bằng commit SHA. Deploy **không tự execute**.

Filesystem Cloud Run dùng RAM. Volume scratch 4 GiB ở `/work` được giới hạn để tránh dùng hết 8 GiB; video lớn có thể đầy scratch và cần cấu hình lại sau đo đạc. Không tăng RAM/timeout tự động. FFmpeg giữ 2 threads. Tasks/parallelism chỉ giới hạn trong **một execution**; nhiều upload có thể tạo nhiều executions và tăng chi phí. DB claim từng job, không phải exactly-once.

Drain chờ retry gần trong DB thay vì thoát ngay sau lỗi tạm thời. Công việc lịch xa/lease hết hạn cần trigger bảo trì ở bước 7.

## 6. Dispatcher trên Cloudflare

Sau khi job đã tồn tại:

```bash
gcloud run jobs add-iam-policy-binding portfolio-media-worker --region="$TASK_REGION" --project="$TASK_PROJECT_ID" --member="serviceAccount:portfolio-media-dispatcher@${TASK_PROJECT_ID}.iam.gserviceaccount.com" --role=roles/run.invoker
```

Dispatcher chỉ có roles/run.invoker trên job này, không đọc DB/R2/Secret Manager. Tạo key JSON cho dispatcher nếu chính sách tổ chức cho phép; đây là bước tạo credential cần chủ tài khoản xác nhận. Lưu JSON vào secret `GCP_SERVICE_ACCOUNT_JSON` của Worker website `portfolio`, không gửi chat/commit. Nếu policy cấm key, chọn federation thay vì tắt policy.

Website dùng Web Crypto RS256 để ký JWT, đổi access token tại Google endpoint cố định rồi gọi jobs:run. Không gửi trực tiếp private key đến Google, không dùng google-auth-library. Token chỉ cache trong isolate.

Sau khi kiểm thử job và IAM thật thành công, điền projectId/region/jobName trong `cloud-run.settings.json`, đổi enabled=true rồi commit/push để website tự deploy. Runtime bên trong Job vẫn poll; website mới dùng cloud-run. Không bật dispatch trước khi secret Cloudflare đã được thêm.

## 7. Nghiệm thu, bảo trì, rollback

1. Execute job bằng Console hoặc gcloud run jobs execute, kiểm tra logs/config. Không seed/reset/migrate DB production.
2. Chờ worker local xong job rồi Ctrl+C. Upload ảnh/video nhỏ từ website, kiểm tra job tự chạy, READY, publish/unpublish và public/private media khi máy local không chạy worker. Production đã qua bài này với ảnh và video 61 giây, gồm HLS và MP4 range; fixtures và session kiểm thử đã dọn. Không cần chạy lại worker local khi upload lần sau.
3. Bảo trì bằng Cloud Scheduler `portfolio-media-reconcile`: mỗi 15 phút POST `/api/internal/reconcile` với Bearer WORKER_SECRET trong header. Endpoint chỉ dispatch khi có job đến hạn; dọn session/rate limit và phục hồi lease. Không đặt secret trong URL. Scheduler có biểu phí riêng; khi đổi WORKER_SECRET phải cập nhật cả runtime secrets, website và Scheduler header.
4. Trigger Google lỗi không làm mất job DB đã ghi; sửa IAM/key rồi reconcile/dispatch lại. Retry sau OOM/timeout có thể bắt đầu khi lease 2 phút chưa hết, nên cần trigger phục hồi định kỳ. Không sửa READY/FAILED hàng loạt.
5. Theo dõi executions và Artifact Registry/source staging/log storage. Cleanup image cần preview và giữ bản rollback.

Rollback: enabled=false rồi deploy website lại, chờ remote executions kết thúc trước khi chạy local poll. Không xóa secrets/bucket/DB để tắt dispatch. Git push hiện tự deploy web, chưa tự build/deploy image Cloud Run; cần pipeline riêng được cấu hình sau khi có project.

### Xóa dự án và media

Nút Xóa dự án và media tự gỡ dự án khỏi website và xóa bản ghi dự án ngay, không cần unpublish trước. Media không còn được dự án khác dùng bị ẩn khỏi thư viện ngay và dọn vĩnh viễn trong nền. Task dùng loại `UNPUBLISH_PROJECT` với payload `action: DELETE_PROJECT_MEDIA`, không cần thêm enum/migration. Task chờ producer đang chạy dừng rồi mới xóa tệp; defer không tăng số lần thất bại. Vì worker cũ không hiểu payload này, phải build/deploy image mới trước khi push bản web tương ứng. Khi cần rollback, giữ worker mới cho tới khi các cleanup tasks đã hoàn tất.

Kiểm tra task qua Cloud Run logs và ProcessingJob `cleanupJobId` trả về từ API. Nếu R2 lỗi, worker thử lại; Scheduler phục hồi lease hết hạn. Không restore media đã xóa cùng dự án. URL legacy ngoài R2 chỉ được gỡ tham chiếu; credential hiện tại không có quyền xóa object của dịch vụ cũ.

Nguồn: [Create jobs](https://docs.cloud.google.com/run/docs/create-jobs), [Execute/IAM](https://docs.cloud.google.com/run/docs/execute/jobs), [Cloud Build](https://docs.cloud.google.com/build/docs/building/build-containers), [memory](https://docs.cloud.google.com/run/docs/configuring/jobs/memory-limits), [scratch volume](https://docs.cloud.google.com/run/docs/configuring/jobs/in-memory-volume-mounts), [pricing](https://cloud.google.com/run/pricing).
