locals {
  region  = "eu-west-1"
  profile = "sso-profile"
}

terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    vercel = {
      source  = "vercel/vercel"
      version = "~> 5.33"
    }
    bonsai = {
      source  = "omc/bonsai"
      version = "~> 1.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  backend "s3" {
    bucket       = "digitalorganising-cac-terraform-state-delta"
    key          = "terraform.tfstate"
    region       = "eu-west-1"
    encrypt      = true
    use_lockfile = true
    profile      = "sso-profile"
    assume_role = {
      role_arn = "arn:aws:iam::510900713680:role/digitalorganising-cac-admin"
    }
  }

  required_version = ">= 1.2.0"
}

provider "aws" {
  region  = local.region
  profile = local.profile
}

# Authenticates with OIDC token exchange (provider >= 5.32.2): pass the caller's
# identity token in VERCEL_TERRAFORM_OIDC_TOKEN (or a file path in
# VERCEL_TERRAFORM_OIDC_TOKEN_FILE_PATH). It must match an OIDC policy on the team.
# VERCEL_API_TOKEN, if set, takes precedence over OIDC, so leave it unset.
provider "vercel" {
  team = "digital-organising"
}
