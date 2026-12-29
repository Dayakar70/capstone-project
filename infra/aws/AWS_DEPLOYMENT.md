# AWS Deployment Guide — OpsDesk AI

This folder provides two ready-to-use AWS deployment paths:

## Option A: EC2 + Docker Compose (Fastest & Lowest Cost for Live Demos)
Ideal for student/team capstone demonstrations on AWS Free Tier (`t3.micro` or `t3.small`).

1. Launch an **Ubuntu 22.04** or **Amazon Linux 2023** EC2 instance in your AWS Console.
2. Configure Security Group inbound rules:
   - SSH (`22`) from your IP
   - HTTP (`80`) from `0.0.0.0/0`
   - Optional: `8000` from your IP for direct Swagger `/docs` debugging
3. SSH into the instance, clone the repository, and run:
   ```bash
   cp .env.example .env
   # Edit .env to set a strong POSTGRES_PASSWORD and optional GEMINI_API_KEY / OPENAI_API_KEY
   chmod +x infra/aws/deploy-ec2.sh
   ./infra/aws/deploy-ec2.sh
   ```
4. Verify:
   - App UI: `http://<EC2-PUBLIC-IP>/`
   - Swagger API Docs: `http://<EC2-PUBLIC-IP>/docs`
   - Health Endpoint: `http://<EC2-PUBLIC-IP>/api/health`

## Option B: Production Terraform Template (ECS Fargate + RDS PostgreSQL + ECR)
Located in `infra/aws/terraform/`.

```bash
cd infra/aws/terraform
cp terraform.tfvars.example terraform.tfvars
# Update db_password, region, and image tags
terraform init
terraform plan
terraform apply
```

### Resources Provisioned by Terraform
- **Amazon ECR** repositories for `backend` and `frontend`
- **Amazon RDS PostgreSQL 16** database instance (`db.t4g.micro`)
- **Application Load Balancer (ALB)** routing `/api/*`, `/docs`, and `/openapi.json` to the backend target group and `/` to the frontend target group
- **Security Groups** chaining `ALB → ECS tasks (80/8000) → RDS PostgreSQL (5432)`
- **Amazon ECS Cluster** with **Fargate** task definitions, services, and CloudWatch log groups for both backend and frontend

> **Hardening note for production:** The template runs ECS tasks in the default subnets with `assign_public_ip = true` and passes secrets via task environment variables to avoid NAT Gateway costs during demos. Before production use, move ECS/RDS into private subnets, enable HTTPS/ACM on the ALB, and store `db_password` and LLM keys in AWS Secrets Manager.

## Automated CI/CD via GitHub Actions
In `.github/workflows/ci.yml`, set repository variable `ENABLE_AWS_DEPLOY=true` and secrets:
- `AWS_EC2_HOST`
- `AWS_EC2_USER`
- `AWS_EC2_SSH_KEY`

Every push to `main` passing tests & Docker builds will automatically redeploy to EC2.

## Cost Safety Reminder
After completing your live demonstration, stop or terminate EC2/RDS resources (`terraform destroy`) so you do not incur ongoing AWS charges.
