#!/usr/bin/env bash
set -euo pipefail
: "${DOCKER_USERNAME:?Set the Docker Hub username in Travis}"
: "${DOCKER_PASSWORD:?Set the Docker Hub write token in Travis}"
: "${TRAVIS_COMMIT:?Run from a Travis build}"
printf '%s' "$DOCKER_PASSWORD" | docker login --username "$DOCKER_USERNAME" --password-stdin
trap 'docker logout >/dev/null' EXIT
for image in udagram-api-user udagram-api-feed udagram-frontend reverseproxy; do
  release="$DOCKER_USERNAME/$image:$TRAVIS_COMMIT"
  docker tag "$image:local" "$release"
  docker push "$release"
done
