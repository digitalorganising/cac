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
