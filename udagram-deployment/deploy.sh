#!/usr/bin/env bash
# Run from the directory containing the manifests. Keep credentials out of files and argv.
set -euo pipefail
cd "$(dirname "$0")"
: "${EKS_CLUSTER:?Set the expected EKS cluster name}"
: "${RDS_CA_FILE:?Set the path to the RDS trust bundle}"
[[ -s "$RDS_CA_FILE" ]] || { echo "Missing RDS trust bundle" >&2; exit 1; }
for key in DOCKER_USERNAME IMAGE_TAG POSTGRES_HOST POSTGRES_DB AWS_BUCKET AWS_REGION; do
  [[ ${!key:-} =~ ^[A-Za-z0-9_.-]+$ ]] || { echo "Missing or invalid $key" >&2; exit 1; }
done
[[ $IMAGE_TAG =~ ^[0-9a-f]{40}$ ]] || { echo "Set IMAGE_TAG to the source commit SHA used for all four images" >&2; exit 1; }
for key in POSTGRES_USERNAME POSTGRES_PASSWORD JWT_SECRET; do
  [[ -n ${!key:-} && ${!key} != *$'\n'* && ${!key} != *$'\r'* ]] ||
    { echo "Missing or invalid $key" >&2; exit 1; }
done
[[ ${#JWT_SECRET} -ge 32 ]] || { echo "Use a JWT secret of at least 32 characters" >&2; exit 1; }
context=$(kubectl config current-context)
[[ "$context" == arn:aws:eks:"$AWS_REGION":*:cluster/"$EKS_CLUSTER" ]] ||
  { echo "Choose the intended EKS context using aws eks update-kubeconfig" >&2; exit 1; }
kube() { kubectl --context "$context" --namespace udagram "$@"; }
kube create namespace udagram --dry-run=client -o yaml | kube apply -f -
kube create serviceaccount udagram-feed --dry-run=client -o yaml | kube apply -f -
for key in POSTGRES_USERNAME POSTGRES_PASSWORD JWT_SECRET; do
  printf '%s=%s\n' "$key" "${!key}"
done | kube create secret generic env-secret --from-env-file=/dev/stdin --dry-run=client -o yaml |
  kube apply --server-side -f -
kube create configmap rds-trust --from-file="rds.pem=$RDS_CA_FILE" --dry-run=client -o yaml | kube apply -f -
render() {
  sed -e 's/${DOCKER_USERNAME}/'"$DOCKER_USERNAME"'/g' \
      -e 's/${IMAGE_TAG}/'"$IMAGE_TAG"'/g' \
      -e 's/${POSTGRES_HOST}/'"$POSTGRES_HOST"'/g' \
      -e 's/${POSTGRES_DB}/'"$POSTGRES_DB"'/g' \
      -e 's/${AWS_BUCKET}/'"$AWS_BUCKET"'/g' \
      -e 's/${AWS_REGION}/'"$AWS_REGION"'/g' "$1"
}
render env-configmap.yaml | kube apply -f -
for file in *-service.yaml; do kube apply -f "$file"; done
for file in *-deployment.yaml; do render "$file" | kube apply -f -; done
for file in *-hpa.yaml; do kube apply -f "$file"; done
for service in backend-user backend-feed reverseproxy frontend; do
  kube rollout status deployment/"$service" --timeout=180s
done
