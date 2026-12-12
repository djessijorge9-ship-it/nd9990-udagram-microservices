#!/usr/bin/env bash
set -euo pipefail
: "${DOCKER_USERNAME:?Set the Docker Hub username in Travis}"
: "${DOCKER_PASSWORD:?Set the Docker Hub write token in Travis}"
: "${TRAVIS_COMMIT:?Run from a Travis build}"
[[ "$TRAVIS_COMMIT" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid commit SHA" >&2; exit 1; }
printf '%s' "$DOCKER_PASSWORD" | docker login --username "$DOCKER_USERNAME" --password-stdin
trap 'docker logout >/dev/null' EXIT
unset DOCKER_PASSWORD
images=(udagram-api-user udagram-api-feed udagram-frontend reverseproxy)
for image in "${images[@]}"; do
  release="$DOCKER_USERNAME/$image:$TRAVIS_COMMIT"
  docker tag "$image:local" "$release"
  docker push "$release"
done
printf 'Published %d Docker Hub images at commit %s\n' "${#images[@]}" "$TRAVIS_COMMIT"
printf '  %s\n' "${images[@]}"
