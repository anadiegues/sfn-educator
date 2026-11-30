#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${1:-ge-demos-492017}"
REGION="${2:-us-east1}"
SERVICE_NAME="sfn-educator"
GEMINI_MODEL="${GEMINI_MODEL:-gemini-4-hydrogen}"

echo "Deploying ${SERVICE_NAME} to project=${PROJECT_ID}, region=${REGION}, model=${GEMINI_MODEL}..."

gcloud run deploy "${SERVICE_NAME}" \
  --source . \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --set-env-vars "GOOGLE_CLOUD_PROJECT=${PROJECT_ID},GOOGLE_CLOUD_LOCATION=global,GOOGLE_GENAI_USE_VERTEXAI=true,GEMINI_MODEL=${GEMINI_MODEL}" \
  --allow-unauthenticated \
  --quiet
