locals {
  # Used instead of the project resource's name, so that project changes don't
  # defer the IAM trust policy to apply time
  vercel_project_name = "cac-webapp"
}

resource "vercel_project" "cac_webapp" {
  name         = local.vercel_project_name
  framework    = "nextjs"
  node_version = "24.x" # keep in step with webapp/.nvmrc

  oidc_token_config = {
    enabled     = true
    issuer_mode = "team"
  }

  # Match the live project: provider v5 otherwise unsets these.
  skew_protection = "12 hours"
  resource_config = {
    fluid                    = true
    function_default_regions = ["iad1"]
  }
}

locals {
  vercel_envs = ["production", "preview", "development"]
}

resource "vercel_project_environment_variable" "cac_webapp_opensearch_endpoint" {
  project_id = vercel_project.cac_webapp.id
  key        = "OPENSEARCH_ENDPOINT"
  value      = local.opensearch_endpoint
  target     = local.vercel_envs
  sensitive  = false
}

resource "vercel_project_environment_variable" "cac_webapp_opensearch_credentials_secret" {
  project_id = vercel_project.cac_webapp.id
  key        = "OPENSEARCH_CREDENTIALS_SECRET"
  value      = module.opensearch_credentials.arn
  target     = local.vercel_envs
  sensitive  = false
}

resource "vercel_project_environment_variable" "cac_webapp_recognition_index" {
  project_id = vercel_project.cac_webapp.id
  key        = "RECOGNITION_INDEX"
  value      = "recognition-indexed-1012"
  target     = local.vercel_envs
  sensitive  = false
}

resource "vercel_project_environment_variable" "cac_webapp_access_index" {
  project_id = vercel_project.cac_webapp.id
  key        = "ACCESS_INDEX"
  value      = "access-indexed-1012"
  target     = local.vercel_envs
  sensitive  = false
}

resource "vercel_project_environment_variable" "cac_webapp_aws_region" {
  project_id = vercel_project.cac_webapp.id
  key        = "AWS_REGION"
  value      = local.region
  target     = local.vercel_envs
  sensitive  = false
}

resource "vercel_project_environment_variable" "cac_webapp_aws_role_arn" {
  project_id = vercel_project.cac_webapp.id
  key        = "AWS_ROLE_ARN"
  value      = aws_iam_role.cac_webapp_vercel.arn
  target     = local.vercel_envs
  sensitive  = false
}

resource "vercel_project_domain" "cac_digitalorganising" {
  project_id = vercel_project.cac_webapp.id
  domain     = aws_route53_record.digitalorganising_cac.name
}

resource "vercel_project_domain" "cac_digitalorganizing" {
  project_id = vercel_project.cac_webapp.id
  domain     = "cac.digitalorganiz.ing"

  redirect             = vercel_project_domain.cac_digitalorganising.domain
  redirect_status_code = 301
}

# A literal ID, not vercel_project.cac_webapp.team_id: depending on the project defers
# this read to apply time whenever the project changes, which makes the OIDC
# provider's URL unknown and forces Terraform to replace it
data "vercel_team_config" "digitalorganising" {
  id = "team_sWVkxLfcmf8kWIjbZXKbLwrb"
}

resource "aws_iam_openid_connect_provider" "vercel" {
  url = "https://oidc.vercel.com/${data.vercel_team_config.digitalorganising.slug}"
  client_id_list = [
    "https://vercel.com/${data.vercel_team_config.digitalorganising.slug}"
  ]
}

resource "aws_iam_role" "cac_webapp_vercel" {
  name               = "cac-webapp-vercel"
  assume_role_policy = data.aws_iam_policy_document.cac_webapp_vercel_role_trust.json
}

data "aws_iam_policy_document" "cac_webapp_vercel_role_trust" {
  statement {
    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.vercel.arn]
    }
    actions = ["sts:AssumeRoleWithWebIdentity"]
    condition {
      test     = "StringLike"
      variable = "${aws_iam_openid_connect_provider.vercel.url}:sub"
      values   = ["owner:${data.vercel_team_config.digitalorganising.slug}:project:${local.vercel_project_name}:environment:*"]
    }
    condition {
      test     = "StringEquals"
      variable = "${aws_iam_openid_connect_provider.vercel.url}:aud"
      values   = ["https://vercel.com/${data.vercel_team_config.digitalorganising.slug}"]
    }
  }

}

# The project's whole firewall. Terraform owns it: rules added in the Vercel dashboard
# are removed on the next apply unless copied here. Rules run top to bottom.
resource "vercel_firewall_config" "cac_webapp" {
  project_id = vercel_project.cac_webapp.id
  enabled    = true

  managed_rulesets {
    bot_protection {
      action = "challenge"
      active = true
    }
    ai_bots {
      active        = true
      ai_crawlers   = { action = "deny", active = true }
      ai_assistants = { action = "deny", active = true }
    }
  }

  rules {
    # Must stay first: Bot Protection otherwise challenges the recognition scraper's
    # API calls with a 429 (secrets.tf, lambdas/recognition_scraper.py)
    rule {
      name        = "Recognition scraper"
      description = "Let the recognition scraper read the outcomes API"
      condition_group = [{
        conditions = [
          { type = "path", op = "pre", value = "/api/outcomes" },
          { type = "header", key = "x-cac-scraper-key", op = "eq", value = random_password.api_bypass.result },
        ]
      }]
      active = true
      action = { action = "bypass" }
    }

    rule {
      name            = "Rule for JA4 Digest: t13d1517h2_8daaf6152771_cb7bf5808d99"
      description     = "Automatically created from firewall table for JA4 Digest t13d1517h2_8daaf6152771_cb7bf5808d99"
      active          = true
      condition_group = [{ conditions = [{ type = "ja4_digest", op = "eq", value = "t13d1517h2_8daaf6152771_cb7bf5808d99" }] }]
      action          = { action = "challenge" }
    }
    # Keyed by IP, not JA4: a JA4 digest is a TLS fingerprint shared by everyone on the
    # same browser build, so it made one bucket for most visitors. A challenge on a
    # client-side navigation or prefetch is a 429, so the limit leaves room for tab
    # switches and paging (card filter links don't prefetch, to keep requests down).
    rule {
      name            = "Blanket rate limit"
      description     = "Overall rate limit which incurs a challenge"
      active          = true
      condition_group = [{ conditions = [{ type = "path", op = "eq", value = "/" }] }]
      action = {
        action = "rate_limit"
        rate_limit = {
          action = "challenge"
          algo   = "fixed_window"
          keys   = ["ip"]
          limit  = 100
          window = 60
        }
      }
    }
    rule {
      name            = "Rule for JA4 Digest: t13d181300_e8a523a41297_43ade6aba3df"
      description     = "Automatically created from firewall table for JA4 Digest t13d181300_e8a523a41297_43ade6aba3df"
      active          = true
      condition_group = [{ conditions = [{ type = "ja4_digest", op = "eq", value = "t13d181300_e8a523a41297_43ade6aba3df" }] }]
      action          = { action = "challenge" }
    }
    rule {
      name            = "Rule for JA4 Digest: t13d1516h2_8daaf6152771_d8a2da3f94cd"
      description     = "Automatically created from firewall table for JA4 Digest t13d1516h2_8daaf6152771_d8a2da3f94cd"
      active          = false
      condition_group = [{ conditions = [{ type = "ja4_digest", op = "eq", value = "t13d1516h2_8daaf6152771_d8a2da3f94cd" }] }]
      action          = { action = "deny" }
    }
    rule {
      name            = "Googlebot rate limit"
      description     = "Automatically created from firewall table for User Agent Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.8103.78 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
      active          = false
      condition_group = [{ conditions = [{ type = "geo_as_number", op = "eq", value = "15169" }] }]
      action = {
        action = "rate_limit"
        rate_limit = {
          action = "rate_limit"
          algo   = "fixed_window"
          keys   = ["ja4"]
          limit  = 1
          window = 60
        }
      }
    }
    rule {
      name            = "Rule for User Agent: Mozilla/5.0 (compatible; SERankingBacklinksBot/1.0; +https://seranking.com/backlinks-crawler)"
      description     = "Automatically created from firewall table for User Agent Mozilla/5.0 (compatible; SERankingBacklinksBot/1.0; +https://seranking.com/backlinks-crawler)"
      active          = false
      condition_group = [{ conditions = [{ type = "user_agent", op = "eq", value = "Mozilla/5.0 (compatible; SERankingBacklinksBot/1.0; +https://seranking.com/backlinks-crawler)" }] }]
      action          = { action = "deny" }
    }
    rule {
      name            = "Rule for User Agent: Mozilla/5.0 (compatible; ExaSearchBot/1.0; +https://crawler.exa.ai/)"
      description     = "Automatically created from firewall table for User Agent Mozilla/5.0 (compatible; ExaSearchBot/1.0; +https://crawler.exa.ai/)"
      active          = true
      condition_group = [{ conditions = [{ type = "user_agent", op = "eq", value = "Mozilla/5.0 (compatible; ExaSearchBot/1.0; +https://crawler.exa.ai/)" }] }]
      action          = { action = "challenge" }
    }
    rule {
      name            = "Rule for JA4 Digest: t13d1517h2_8daaf6152771_3cbfd9057e0d"
      description     = "Automatically created from firewall table for JA4 Digest t13d1517h2_8daaf6152771_3cbfd9057e0d"
      active          = false
      condition_group = [{ conditions = [{ type = "ja4_digest", op = "eq", value = "t13d1517h2_8daaf6152771_3cbfd9057e0d" }] }]
      action          = { action = "challenge" }
    }
    rule {
      name            = "Rule for JA4 Digest: t13d1517h2_8daaf6152771_dcad5a053991"
      description     = "Automatically created from firewall table for JA4 Digest t13d1517h2_8daaf6152771_dcad5a053991"
      active          = false
      condition_group = [{ conditions = [{ type = "ja4_digest", op = "eq", value = "t13d1517h2_8daaf6152771_dcad5a053991" }] }]
      action          = { action = "challenge" }
    }
    rule {
      name            = "Rule for AS Number: 24940"
      description     = "Automatically created from firewall table for AS Name: Hetzner Online GmbH"
      condition_group = [{ conditions = [{ type = "geo_as_number", op = "eq", value = "24940" }] }]
      action          = { action = "challenge" }
    }
  }
}
