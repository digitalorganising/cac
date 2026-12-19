# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

The full architecture, data-flow and schema-contract guide lives in `AGENTS.md` and is imported here:

@AGENTS.md

## Additional commands

All Python commands run from `pipeline/` via `uv`.

```bash
# First-time setup / after pulling: baml_client/ is gitignored, so generate it before running anything
uv sync --locked --all-extras --dev
uv run baml-cli generate

# Single test file / single test
uv run pytest test/unit_integration/path/to/test_file.py
uv run pytest test/unit_integration/path/to/test_file.py::test_name

# LLM extractor evals (hit live LLMs and fetch real GOV.UK documents; env loaded from dev.env)
uv run pytest test/evals/llm_extractors/test_acceptance_decision.py

# Python lint/format (also run by pre-commit)
uv run ruff check --fix . && uv run ruff format .
```

Webapp (from `webapp/`): `npm run lint` (eslint). A husky pre-commit hook runs prettier via lint-staged on staged `*.{js,css,md}` files.

## Pipeline scripts

`pipeline/scripts/` holds one-off operational scripts (re-indexing recognition outcomes/companies, migrating `outcomes-*` indices to `recognition-*`, importing the withdrawals spreadsheet, Companies House search, event state diagram, UKGWA Part I archive download). `pipeline/README.md` documents downloading the archived Part I CAC site into a WARC and replaying it locally with pywb for scraping.
