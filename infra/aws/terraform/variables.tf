variable "project_name" {
  type        = string
  default     = "opsdesk-ai"
  description = "Prefix used for AWS resources."
}

variable "aws_region" {
  type        = string
  default     = "us-east-1"
  description = "AWS region for deployment."
}

variable "image_tag" {
  type        = string
  default     = "latest"
  description = "Docker image tag pushed to ECR for backend and frontend."
}

variable "db_name" {
  type    = string
  default = "opsdesk"
}

variable "db_username" {
  type    = string
  default = "opsdesk"
}

variable "db_password" {
  type      = string
  sensitive = true
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro"
}

variable "backend_desired_count" {
  type    = number
  default = 1
}

variable "frontend_desired_count" {
  type    = number
  default = 1
}

variable "cors_origins" {
  type        = string
  default     = ""
  description = "Comma-separated CORS origins. Defaults to the ALB HTTP URL when empty."
}

variable "llm_provider" {
  type    = string
  default = "auto"
}

variable "gemini_api_key" {
  type      = string
  default   = ""
  sensitive = true
}

variable "openai_api_key" {
  type      = string
  default   = ""
  sensitive = true
}
