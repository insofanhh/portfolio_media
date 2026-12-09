#!/usr/bin/env bash
set -euo pipefail

project="${1:?Pass the verified Google Cloud Project ID}"
region="${2:-asia-southeast1}"
if [[ ! "$project" =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ || ! "$region" =~ ^[a-z]+-[a-z]+[0-9]$ ]]; then echo "Invalid project/region" >&2; exit 1; fi
if [[ "${ALLOW_GCP_DEPLOY:-}" != "1" ]]; then echo "Review billing, IAM, runtime secrets and target project before setting ALLOW_GCP_DEPLOY=1." >&2; exit 1; fi
if [[ ! -f .local/gcp-runtime.yaml ]]; then echo "Prepare .local/gcp-runtime.yaml with NON-SECRET runtime values first." >&2; exit 1; fi
if ! command -v gcloud >/dev/null; then echo "Run from authenticated Google Cloud Shell or install gcloud." >&2; exit 1; fi
if [[ "$(gcloud config get-value project 2>/dev/null)" != "$project" ]]; then echo "Active gcloud project does not match the requested project. Select and verify it first." >&2; exit 1; fi

job=portfolio-media-worker
repository=portfolio-media
runtime_account="portfolio-media-runtime@${project}.iam.gserviceaccount.com"
for secret in portfolio-database-url portfolio-r2-access-key portfolio-r2-secret-key portfolio-worker-secret; do
  gcloud secrets versions access latest --secret="$secret" --project="$project" >/dev/null
done
gcloud iam service-accounts describe "$runtime_account" --project="$project" >/dev/null
gcloud artifacts repositories describe "$repository" --location="$region" --project="$project" >/dev/null
tag=$(git rev-parse HEAD)
image="${region}-docker.pkg.dev/${project}/${repository}/worker:${tag}"
gcloud builds submit --project="$project" --region="$region" --config=deploy/gcp/cloudbuild.yaml --substitutions="_IMAGE=${image}" \
  --service-account="projects/${project}/serviceAccounts/portfolio-media-builder@${project}.iam.gserviceaccount.com" \
  --gcs-source-staging-dir="gs://${project}-portfolio-build-source/source" .
# 1 task/parallelism applies to each execution, NOT a global concurrency limit.
# Small bounded RAM-backed scratch volume fails writes cleanly rather than consuming all RAM.
gcloud run jobs deploy "$job" --project="$project" --region="$region" \
  --image="$image" --service-account="$runtime_account" \
  --tasks=1 --parallelism=1 --cpu=2 --memory=8Gi --task-timeout=6h --max-retries=1 \
  --env-vars-file=.local/gcp-runtime.yaml \
  --set-secrets=DATABASE_URL=portfolio-database-url:latest,R2_ACCESS_KEY_ID=portfolio-r2-access-key:latest,R2_SECRET_ACCESS_KEY=portfolio-r2-secret-key:latest,WORKER_SECRET=portfolio-worker-secret:latest \
  --add-volume=name=media-work,type=in-memory,size-limit=4Gi \
  --add-volume-mount=volume=media-work,mount-path=/work
echo "Job deployed but NOT executed. Test before enabling website dispatch in cloud-run.settings.json."
