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

module "scraper" {
  source        = "./modules/lambda"
  name          = "pipeline-scraper"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.scraper.handler"]
  timeout       = 60 * 15
  memory_size   = 3008
  environment = {
    OPENSEARCH_ENDPOINT           = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET = module.opensearch_credentials.arn
    API_BASE                      = "https://${vercel_project_domain.cac_digitalorganising.domain}/api"
    OPENSEARCH_BATCH_SIZE         = local.opensearch_ingest_batch_size
  }
}

module "augmenter" {
  source        = "./modules/lambda"
  name          = "pipeline-augmenter"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.augmenter.handler"]
  timeout       = 60 * 15
  memory_size   = 512
  environment = {
    OPENSEARCH_ENDPOINT           = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET = module.opensearch_credentials.arn
    GOOGLE_API_KEY_SECRET         = module.google_api_key.arn
  }
}


module "indexer" {
  source        = "./modules/lambda"
  name          = "pipeline-indexer"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.indexer.handler"]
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

module "pipeline_step_function" {
  source  = "terraform-aws-modules/step-functions/aws"
  version = "5.0.1"

  name = "cac-pipeline"
  type = "STANDARD"

  definition = templatefile("${path.module}/state-machine/pipeline.asl.json", {
    scraper_lambda_arn               = module.scraper.function.arn
    augmenter_lambda_arn             = module.augmenter.function.arn
    indexer_lambda_arn               = module.indexer.function.arn
    company_disambiguator_lambda_arn = module.company_disambiguator.function.arn
    map_run_label                    = local.map_run_label
  })

  service_integrations = {
    lambda = {
      lambda = [
        module.scraper.function.arn,
        module.augmenter.function.arn,
        module.indexer.function.arn,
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
  machine_execution_arn = "arn:aws:states:${local.region}:${data.aws_caller_identity.current.account_id}:execution:${module.pipeline_step_function.state_machine_name}"
}

data "aws_iam_policy_document" "step_function_self_execution" {
  statement {
    effect = "Allow"
    actions = [
      "states:StartExecution"
    ]
    resources = [module.pipeline_step_function.state_machine_arn]
  }
  statement {
    effect = "Allow"
    actions = [
      "states:DescribeExecution"
    ]
    resources = ["${local.machine_execution_arn}:*"]
  }
  statement {
    effect = "Allow"
    actions = [
      "states:RedriveExecution"
    ]
    resources = ["${local.machine_execution_arn}/${local.map_run_label}:*"]
  }
}

resource "aws_iam_role_policy" "step_function_self_execution" {
  name   = "step-function-self-execution"
  role   = module.pipeline_step_function.role_name
  policy = data.aws_iam_policy_document.step_function_self_execution.json
}

# Right of Access: a separate, uncoupled pipeline built from the same image.

module "right_of_access_scraper" {
  source        = "./modules/lambda"
  name          = "pipeline-right-of-access-scraper"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.right_of_access_scraper.handler"]
  timeout       = 60 * 15
  memory_size   = 3008
  environment = {
    OPENSEARCH_ENDPOINT           = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET = module.opensearch_credentials.arn
    OPENSEARCH_BATCH_SIZE         = local.opensearch_ingest_batch_size
  }
}

module "right_of_access_augmenter" {
  source        = "./modules/lambda"
  name          = "pipeline-right-of-access-augmenter"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.right_of_access_augmenter.handler"]
  timeout       = 60 * 15
  memory_size   = 512
  environment = {
    OPENSEARCH_ENDPOINT           = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET = module.opensearch_credentials.arn
  }
}

module "right_of_access_indexer" {
  source        = "./modules/lambda"
  name          = "pipeline-right-of-access-indexer"
  image_uri     = "${aws_ecr_repository.pipeline.repository_url}:latest"
  image_command = ["lambdas.right_of_access_indexer.handler"]
  timeout       = 60 * 15
  memory_size   = 512
  environment = {
    OPENSEARCH_ENDPOINT           = local.opensearch_endpoint
    OPENSEARCH_CREDENTIALS_SECRET = module.opensearch_credentials.arn
  }
}

module "right_of_access_step_function" {
  source  = "terraform-aws-modules/step-functions/aws"
  version = "5.0.1"

  name = "right-of-access-pipeline"
  type = "STANDARD"

  definition = templatefile("${path.module}/state-machine/right-of-access-pipeline.asl.json", {
    scraper_lambda_arn   = module.right_of_access_scraper.function.arn
    augmenter_lambda_arn = module.right_of_access_augmenter.function.arn
    indexer_lambda_arn   = module.right_of_access_indexer.function.arn
    map_run_label        = local.map_run_label
  })

  service_integrations = {
    lambda = {
      lambda = [
        module.right_of_access_scraper.function.arn,
        module.right_of_access_augmenter.function.arn,
        module.right_of_access_indexer.function.arn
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
  right_of_access_execution_arn = "arn:aws:states:${local.region}:${data.aws_caller_identity.current.account_id}:execution:${module.right_of_access_step_function.state_machine_name}"
}

# The distributed Map starts, describes and redrives child executions of its own state machine.
data "aws_iam_policy_document" "right_of_access_step_function_self_execution" {
  statement {
    effect = "Allow"
    actions = [
      "states:StartExecution"
    ]
    resources = [module.right_of_access_step_function.state_machine_arn]
  }
  statement {
    effect = "Allow"
    actions = [
      "states:DescribeExecution"
    ]
    resources = ["${local.right_of_access_execution_arn}:*"]
  }
  statement {
    effect = "Allow"
    actions = [
      "states:RedriveExecution"
    ]
    resources = ["${local.right_of_access_execution_arn}/${local.map_run_label}:*"]
  }
}

resource "aws_iam_role_policy" "right_of_access_step_function_self_execution" {
  name   = "step-function-self-execution"
  role   = module.right_of_access_step_function.role_name
  policy = data.aws_iam_policy_document.right_of_access_step_function_self_execution.json
}
