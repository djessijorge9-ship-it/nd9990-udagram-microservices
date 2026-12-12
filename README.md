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

Use a Bash session on Linux or WSL with Docker Compose, AWS CLI and kubectl. Supply the following as exported environment variables outside the repository.

| Variables | Values |
| --- | --- |
| `POSTGRES_HOST`, `POSTGRES_DB`, `POSTGRES_USERNAME`, `POSTGRES_PASSWORD` | RDS PostgreSQL DNS name, database and application login with table creation rights. Use TCP 5432 and limit ingress to the application network. |
| `RDS_CA_FILE` | Absolute path to the readable [Amazon RDS trust bundle](https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem). The application validates the database certificate. |
| `JWT_SECRET` | Shared random secret. Generate once with `export JWT_SECRET="$(openssl rand -hex 32)"`. |
| `AWS_REGION`, `AWS_BUCKET` | Region and private image bucket. Apply `s3-cors.json` in the bucket's CORS settings for the local web origin. |
| `MEDIA_AWS_ACCESS_KEY_ID`, `MEDIA_AWS_SECRET_ACCESS_KEY`, `MEDIA_AWS_SESSION_TOKEN` | Temporary credentials scoped to `s3:GetObject` and `s3:PutObject` on the bucket's `uploads/*` prefix. Keep these separate from the cluster operator's credentials. |
| `EKS_CLUSTER`, `DOCKER_USERNAME`, `IMAGE_TAG` | Cluster name, Docker Hub namespace and full 40-character commit SHA used by Travis. These are only required for EKS. |

Use a dedicated bucket and database. The local containers need a permitted network path to the database. Keep photos private in S3 and use sample images suitable for sharing on the feed.

## Run locally

```bash
docker compose -f docker-compose-build.yaml build
docker compose up -d
```

Open [Udagram](http://localhost:8100) to register and post a JPEG or PNG of up to 5 MiB. The local reverse proxy also exposes [the feed](http://localhost:8080/api/v0/feed). Stop the containers with `docker compose down`.

## Release and deploy

Connect the repository to Travis CI. Use the `main` branch and create four public Docker Hub repositories named `udagram-api-user`, `udagram-api-feed`, `udagram-frontend` and `reverseproxy`. In Travis settings, set `DOCKER_USERNAME` and a masked `DOCKER_PASSWORD` containing a Docker Hub write token. Travis builds all four images. The deploy step publishes them with the commit SHA so the Kubernetes manifests use the same release.

Use an EKS cluster with ready managed nodes, the Metrics Server add-on, access to the database and network access for Docker Hub and S3. Choose the operator's AWS profile before running these commands.

```bash
aws eks update-kubeconfig --name "$EKS_CLUSTER" --region "$AWS_REGION"
bash udagram-deployment/deploy.sh
kubectl -n udagram port-forward service/frontend 8100:80
```

The script renders non-secret values, streams credentials directly into separate Kubernetes Secrets and applies the manifests in the `udagram` namespace. The frontend remains available at `http://localhost:8100` while the forward is running. The ClusterIP services avoid an external load balancer. Each Deployment starts with two replicas. CPU requests give each autoscaler a baseline for its 70% target, with a ceiling of three replicas per service.

When temporary S3 credentials expire, replace the three media variables, rerun the deployment script and run `kubectl -n udagram rollout restart deployment/backend-feed`. Restart both APIs after changing database credentials or the JWT secret. A token signed with the old secret will require a new login.

API containers write JSON request events to standard output. The service, method, route pattern, status, authentication state and elapsed milliseconds identify failing calls without logging credentials or request bodies.
