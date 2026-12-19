resource "aws_ecr_repository" "pipeline" {
  name = "cac-pipeline"
}

resource "aws_ecr_lifecycle_policy" "pipeline" {
  repository = aws_ecr_repository.pipeline.name
  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Keep only the last 2 images"
        selection = {
          tagStatus   = "any"
          countType   = "imageCountMoreThan"
          countNumber = 2
        }
        action = {
          type = "expire"
        }
      }
    ]
  })
}

locals {
  opensearch_endpoint          = "${bonsai_cluster.cac_search.access.scheme}://${bonsai_cluster.cac_search.access.host}:${bonsai_cluster.cac_search.access.port}"
  opensearch_ingest_batch_size = 20
}

resource "aws_ssm_parameter" "opensearch_endpoint" {
  name  = "opensearch-endpoint"
  type  = "String"
  value = local.opensearch_endpoint
}

module "recognition_scraper" {
  source        = "./modules/lambda"
  name          = "pipeline-recognition-scraper"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.recognition_scraper.handler"]
  timeout       = 60 * 15
  memory_size   = 3008
  environment = {
    OPENSEARCH_ENDPOINT           = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET = module.opensearch_credentials.arn
    API_BASE                      = "https://${vercel_project_domain.cac_digitalorganising.domain}/api"
    API_BYPASS_SECRET             = module.api_bypass_secret.arn
    OPENSEARCH_BATCH_SIZE         = local.opensearch_ingest_batch_size
  }
}

module "recognition_augmenter" {
  source        = "./modules/lambda"
  name          = "pipeline-recognition-augmenter"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.recognition_augmenter.handler"]
  timeout       = 60 * 15
  memory_size   = 512
  environment = {
    OPENSEARCH_ENDPOINT           = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET = module.opensearch_credentials.arn
    GOOGLE_API_KEY_SECRET         = module.google_api_key.arn
  }
}


module "recognition_indexer" {
  source        = "./modules/lambda"
  name          = "pipeline-recognition-indexer"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.recognition_indexer.handler"]
  timeout       = 60 * 15
  memory_size   = 512
  environment = {
    OPENSEARCH_ENDPOINT           = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET = module.opensearch_credentials.arn
  }
}

module "company_disambiguator" {
  source        = "./modules/lambda"
  name          = "pipeline-company-disambiguator"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.company_disambiguator.handler"]
  timeout       = 60 * 15
  memory_size   = 512
  environment = {
    CH_API_BASE                    = "https://api.company-information.service.gov.uk"
    COMPANIES_HOUSE_API_KEY_SECRET = module.companies_house_api_key.arn
    OPENSEARCH_ENDPOINT            = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET  = module.opensearch_credentials.arn
    GOOGLE_API_KEY_SECRET          = module.google_api_key.arn
  }
}

locals {
  map_run_label = "MapDecisions"
}

module "recognition_step_function" {
  source  = "terraform-aws-modules/step-functions/aws"
  version = "5.0.1"

  name = "recognition-pipeline"
  type = "STANDARD"

  definition = templatefile("${path.module}/state-machine/recognition-pipeline.asl.json", {
    scraper_lambda_arn               = module.recognition_scraper.function.arn
    augmenter_lambda_arn             = module.recognition_augmenter.function.arn
    indexer_lambda_arn               = module.recognition_indexer.function.arn
    company_disambiguator_lambda_arn = module.company_disambiguator.function.arn
    map_run_label                    = local.map_run_label
  })

  service_integrations = {
    lambda = {
      lambda = [
        module.recognition_scraper.function.arn,
        module.recognition_augmenter.function.arn,
        module.recognition_indexer.function.arn,
        module.company_disambiguator.function.arn
      ]
    }
  }

  cloudwatch_log_group_retention_in_days = 3
  logging_configuration = {
    include_execution_data = true
    level                  = "ALL"
  }
}

locals {
  recognition_execution_arn = "arn:aws:states:${local.region}:${data.aws_caller_identity.current.account_id}:execution:${module.recognition_step_function.state_machine_name}"
}

data "aws_iam_policy_document" "recognition_step_function_self_execution" {
  statement {
    effect = "Allow"
    actions = [
      "states:StartExecution"
    ]
    resources = [module.recognition_step_function.state_machine_arn]
  }
  statement {
    effect = "Allow"
    actions = [
      "states:DescribeExecution"
    ]
    resources = ["${local.recognition_execution_arn}:*"]
  }
  statement {
    effect = "Allow"
    actions = [
      "states:RedriveExecution"
    ]
    resources = ["${local.recognition_execution_arn}/${local.map_run_label}:*"]
  }
}

resource "aws_iam_role_policy" "recognition_step_function_self_execution" {
  name   = "step-function-self-execution"
  role   = module.recognition_step_function.role_name
  policy = data.aws_iam_policy_document.recognition_step_function_self_execution.json
}

# Access cases: a separate, uncoupled pipeline built from the same image.

module "access_scraper" {
  source        = "./modules/lambda"
  name          = "pipeline-access-scraper"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.access_scraper.handler"]
  timeout       = 60 * 15
  memory_size   = 3008
  environment = {
    OPENSEARCH_ENDPOINT           = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET = module.opensearch_credentials.arn
    OPENSEARCH_BATCH_SIZE         = local.opensearch_ingest_batch_size
  }
}

module "access_augmenter" {
  source        = "./modules/lambda"
  name          = "pipeline-access-augmenter"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.access_augmenter.handler"]
  timeout       = 60 * 15
  memory_size   = 512
  environment = {
    OPENSEARCH_ENDPOINT           = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET = module.opensearch_credentials.arn
  }
}

module "access_indexer" {
  source        = "./modules/lambda"
  name          = "pipeline-access-indexer"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.access_indexer.handler"]
  timeout       = 60 * 15
  memory_size   = 512
  environment = {
    OPENSEARCH_ENDPOINT           = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET = module.opensearch_credentials.arn
  }
}

module "access_step_function" {
  source  = "terraform-aws-modules/step-functions/aws"
  version = "5.0.1"

  name = "access-pipeline"
  type = "STANDARD"

  definition = templatefile("${path.module}/state-machine/access-pipeline.asl.json", {
    scraper_lambda_arn   = module.access_scraper.function.arn
    augmenter_lambda_arn = module.access_augmenter.function.arn
    indexer_lambda_arn   = module.access_indexer.function.arn
    map_run_label        = local.map_run_label
  })

  service_integrations = {
    lambda = {
      lambda = [
        module.access_scraper.function.arn,
        module.access_augmenter.function.arn,
        module.access_indexer.function.arn
      ]
    }
  }

  cloudwatch_log_group_retention_in_days = 3
  logging_configuration = {
    include_execution_data = true
    level                  = "ALL"
  }
}

locals {
  access_execution_arn = "arn:aws:states:${local.region}:${data.aws_caller_identity.current.account_id}:execution:${module.access_step_function.state_machine_name}"
}

# The distributed Map starts, describes and redrives child executions of its own state machine.
data "aws_iam_policy_document" "access_step_function_self_execution" {
  statement {
    effect = "Allow"
    actions = [
      "states:StartExecution"
    ]
    resources = [module.access_step_function.state_machine_arn]
  }
  statement {
    effect = "Allow"
    actions = [
      "states:DescribeExecution"
    ]
    resources = ["${local.access_execution_arn}:*"]
  }
  statement {
    effect = "Allow"
    actions = [
      "states:RedriveExecution"
    ]
    resources = ["${local.access_execution_arn}/${local.map_run_label}:*"]
  }
}

resource "aws_iam_role_policy" "access_step_function_self_execution" {
  name   = "step-function-self-execution"
  role   = module.access_step_function.role_name
  policy = data.aws_iam_policy_document.access_step_function_self_execution.json
}
