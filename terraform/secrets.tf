module "google_api_key" {
  source         = "./modules/secret"
  name           = "google-api-key"
  description    = "Secret for the CAC pipeline google api key"
  accessor_roles = [module.recognition_augmenter.role.name, module.company_disambiguator.role.name]
}

module "opensearch_credentials" {
  source      = "./modules/secret"
  name        = "opensearch-credentials"
  description = "Secret for the CAC pipeline opensearch credentials"
  accessor_roles = [
    module.recognition_augmenter.role.name,
    module.recognition_indexer.role.name,
    module.recognition_scraper.role.name,
    module.company_disambiguator.role.name,
    module.access_scraper.role.name,
    module.access_augmenter.role.name,
    module.access_indexer.role.name,
    aws_iam_role.cac_webapp_vercel.name,
    aws_iam_role.github_actions.name
  ]
}

module "companies_house_api_key" {
  source         = "./modules/secret"
  name           = "companies-house-api-key"
  description    = "Secret for the CAC pipeline companies house api key"
  accessor_roles = [module.company_disambiguator.role.name]
}

# Sent by the recognition scraper as x-cac-scraper-key; Vercel's firewall bypasses
# its challenges for requests carrying it (see vercel.tf)
module "api_bypass_secret" {
  source         = "./modules/secret"
  name           = "cac-api-bypass-key"
  description    = "Header value that lets the recognition scraper past Vercel's firewall"
  accessor_roles = [module.recognition_scraper.role.name]
}

resource "random_password" "api_bypass" {
  length  = 48
  special = false
}

resource "aws_secretsmanager_secret_version" "api_bypass" {
  secret_id     = module.api_bypass_secret.arn
  secret_string = random_password.api_bypass.result
}
