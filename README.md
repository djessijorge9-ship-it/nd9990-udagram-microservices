# Udagram on Kubernetes

This project splits the [Udacity Udagram starter](https://github.com/udacity/cd0354-monolith-to-microservices-project) into four images. The Ionic client calls the same origin at `/api/v0`. Nginx forwards those requests to the reverse proxy. Its routes preserve the complete path.

| Service | Port | Responsibility |
| --- | ---: | --- |
| frontend | 80 | Serves the Angular application and forwards API traffic |
| reverseproxy | 8080 | Routes `/users` and `/feed` to independent backends |
| backend-user | 8080 | Registers users, checks password hashes and issues one-hour tokens |
| backend-feed | 8080 | Reads posts, signs private S3 URLs and saves captions and object keys |

Both APIs share a JWT secret so the feed can validate a token without making a login service call. They own separate PostgreSQL tables. Each service initialises only its own table, under a transactional lock to avoid a race between new replicas. The feed gives the browser a signed PUT URL. After upload the API checks the account prefix, content type and size before saving the post. Each feed request generates fresh read URLs that last five minutes.

## Configuration

Use Bash on Linux or WSL. Local development uses Docker Compose. Deployment uses AWS CLI v2 and kubectl. Supply the following as exported environment variables outside the repository.

| Variables | Values |
| --- | --- |
| `POSTGRES_HOST`, `POSTGRES_DB`, `POSTGRES_USERNAME`, `POSTGRES_PASSWORD` | RDS PostgreSQL DNS name, database and application login with table creation rights. Use TCP 5432 and limit ingress to the application network. |
| `RDS_CA_FILE` | Absolute path to the readable [Amazon RDS trust bundle](https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem). The application validates the database certificate. |
| `JWT_SECRET` | Shared random secret. Generate once with `export JWT_SECRET="$(openssl rand -hex 32)"`. |
| `AWS_REGION`, `AWS_BUCKET` | Region and private image bucket. Apply `s3-cors.json` in the bucket's CORS settings for the local web origin. |
| `MEDIA_AWS_ACCESS_KEY_ID`, `MEDIA_AWS_SECRET_ACCESS_KEY`, `MEDIA_AWS_SESSION_TOKEN` | Local Compose only. Use temporary credentials scoped to `s3:GetObject` and `s3:PutObject` on the bucket's `uploads/*` prefix. Keep these separate from the cluster operator's credentials. |
| `EKS_CLUSTER`, `DOCKER_USERNAME`, `IMAGE_TAG` | Cluster name, Docker Hub namespace and full 40-character source commit SHA for the four published images. Required for EKS. |

Use a dedicated bucket and database. The local containers need a permitted network path to the database. Keep photos private in S3 and use sample images suitable for sharing on the feed.

## Run locally

```bash
docker compose -f docker-compose-build.yaml build
docker compose up -d
```

Open [Udagram](http://localhost:8100) to register and post a JPEG or PNG of up to 5 MiB. The local reverse proxy also exposes [the feed](http://localhost:8080/api/v0/feed). Stop the containers with `docker compose down`.

## Container images

The four repositories in the Docker Hub namespace `djessi123` are `udagram-api-user`, `udagram-api-feed`, `udagram-frontend` and `reverseproxy`. To deploy the images built from the original source commit, set the following variables and continue to the EKS setup.

```bash
export DOCKER_USERNAME=djessi123
export IMAGE_TAG=bbfeb78d9557208868c90f946dd919b3c95141bf
```

### Publish a new release

For Travis CI, enable the GitHub repository and configure `DOCKER_USERNAME` and a masked `DOCKER_PASSWORD` containing a Docker Hub write token. On `main`, Travis builds the four images and runs `publish.sh` to push each image under the full `TRAVIS_COMMIT` SHA. Use that SHA as `IMAGE_TAG`.

For a manual release, start at the root of a clean Git checkout and use a Docker Hub namespace where you have write access. Choose a new, unpublished commit so existing tags stay unchanged. These commands target x86-64 Linux nodes.

```bash
export IMAGE_TAG="$(git rev-parse --verify HEAD)"
(
  set -eu
  test -n "$IMAGE_TAG"
  test -z "$(git status --porcelain)"
  docker login --username "$DOCKER_USERNAME"
  for image in udagram-api-user udagram-api-feed udagram-frontend reverseproxy; do
    source_dir="$image"
    if [ "$image" = reverseproxy ]; then source_dir=udagram-reverseproxy; fi
    docker build --platform linux/amd64 -t "$DOCKER_USERNAME/$image:$IMAGE_TAG" "./$source_dir"
  done
  for image in udagram-api-user udagram-api-feed udagram-frontend reverseproxy; do
    docker push "$DOCKER_USERNAME/$image:$IMAGE_TAG"
  done
)
```

## Configure EKS Pod Identity

Use an EKS cluster with ready x86-64 Linux managed nodes, Metrics Server, database connectivity and network access to Docker Hub, S3 and the EKS Auth API. The node role needs `eks-auth:AssumeRoleForPodIdentity`, included in `AmazonEKSWorkerNodePolicy`. The operator needs permission to manage the add-on and association and pass the feed role.

Select the operator's AWS profile. Set `AWS_REGION`, `AWS_BUCKET` and `EKS_CLUSTER` before continuing. Install the [EKS Pod Identity Agent](https://docs.aws.amazon.com/eks/latest/userguide/pod-id-agent-setup.html) once per cluster. Skip the create command if the add-on is already installed.

```bash
export AWS_DEFAULT_REGION="$AWS_REGION"
aws eks update-kubeconfig --name "$EKS_CLUSTER" --region "$AWS_REGION"
aws eks create-addon --cluster-name "$EKS_CLUSTER" --addon-name eks-pod-identity-agent
aws eks wait addon-active --cluster-name "$EKS_CLUSTER" --addon-name eks-pod-identity-agent
```

Create a dedicated IAM role in the cluster account. The [trust policy](https://docs.aws.amazon.com/eks/latest/userguide/pod-id-role.html) matches the cluster ARN, Kubernetes namespace and service account. Keep Pod Identity session tags enabled so those conditions can match. The role grants just the two S3 object operations on the media prefix.

```bash
(
  set -eu
  cluster_arn=$(aws eks describe-cluster --name "$EKS_CLUSTER" --query cluster.arn --output text)
  role_name="${EKS_CLUSTER}-feed"
  trust=$(cat <<EOF
{
  "Version":"2012-10-17",
  "Statement":[{
    "Effect":"Allow",
    "Principal":{"Service":"pods.eks.amazonaws.com"},
    "Action":["sts:AssumeRole","sts:TagSession"],
    "Condition":{"StringEquals":{
      "aws:RequestTag/eks-cluster-arn":"$cluster_arn",
      "aws:RequestTag/kubernetes-namespace":"udagram",
      "aws:RequestTag/kubernetes-service-account":"udagram-feed"
    }}
  }]
}
EOF
)
  permissions=$(cat <<EOF
{
  "Version":"2012-10-17",
  "Statement":[{
    "Effect":"Allow",
    "Action":["s3:GetObject","s3:PutObject"],
    "Resource":"arn:aws:s3:::${AWS_BUCKET}/uploads/*"
  }]
}
EOF
)
  role_arn=$(aws iam create-role --role-name "$role_name" \
    --assume-role-policy-document "$trust" --query Role.Arn --output text)
  aws iam put-role-policy --role-name "$role_name" \
    --policy-name UdagramPhotos --policy-document "$permissions"
  aws iam wait role-exists --role-name "$role_name"
  aws eks create-pod-identity-association --cluster-name "$EKS_CLUSTER" \
    --namespace udagram --service-account udagram-feed --role-arn "$role_arn"
)
```

The [association](https://docs.aws.amazon.com/eks/latest/userguide/pod-id-association.html) can be created before the Kubernetes service account exists. Allow the association to propagate before starting the feed pods. For an existing cluster with this role and association already configured, proceed directly to deployment.

## Deploy

```bash
bash udagram-deployment/deploy.sh
kubectl -n udagram port-forward service/frontend 8100:80
```

The deployment script creates or updates the `udagram` namespace and `udagram-feed` service account. Only the feed uses this identity. The AWS SDK for JavaScript v3 obtains rotating credentials through its default provider chain. The `env-secret` Kubernetes Secret holds the database login and JWT secret. After changing either, rerun the script and restart both API deployments. A new JWT secret requires users to sign in again.

Open `http://localhost:8100` on the machine running the port forward. The ClusterIP services avoid an external load balancer. Each Deployment starts with two replicas. CPU requests give each autoscaler a baseline for its 70% target, with a ceiling of three replicas per service.

API containers write JSON request events to standard output. The service, method, route pattern, status, authentication state and elapsed milliseconds identify failing calls without logging credentials or request bodies.
