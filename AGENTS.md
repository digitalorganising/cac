# AGENTS.md

Guide for AI agents working on this repository. **Primary focus: how data flows between services and where inter-service contracts live**, so schema changes are made consistently end-to-end.

## What this project does

UK CAC (Central Arbitration Committee) outcomes, of two kinds: **recognition outcomes** (statutory trade union recognition) and **access outcomes** (published from 2026). Both are scraped from GOV.UK, merged into one document per outcome, indexed in OpenSearch, and served by a Next.js webapp; recognition outcomes are also enriched with LLM extraction.

**Vocabulary:** "outcome" means either kind. Say "recognition outcome" or "access outcome" for one kind, in code, API, UI text and docs; never bare "outcome" for recognition, never "case" for access outcomes, and never "right of access" except when quoting GOV.UK (`#right-of-access`).

## Repository layout

| Area | Path | Role |
|------|------|------|
| Pipeline (Lambdas, transforms, types) | `pipeline/` | Scrape → augment → index |
| BAML schemas & LLM prompts | `pipeline/baml_src/` | Structured extraction contracts |
| OpenSearch index mappings (JSON) | `pipeline/index_mappings/` | Strict mappings for indexed docs |
| Infrastructure | `terraform/` | Lambdas, Step Functions, schedules |
| Webapp | `webapp/` | Search UI; reads `recognition-indexed` and `access-indexed` |

## End-to-end data flow (recognition outcomes)

```
GOV.UK (scrapy)
    → Recognition scraper Lambda → recognition-raw[-suffix]          (DecisionRaw)
    → Recognition augmenter Lambda → recognition-augmented[-suffix]  (DecisionAugmented)
    → [acceptance only] Company Disambiguator → companies[-suffix], and `company` on the decision
    → Recognition indexer Lambda → recognition-indexed[-suffix]      (display / filter / facet)
    → Next.js webapp (RECOGNITION_INDEX env)
```

The recognition scraper also **reads** the webapp API (`API_BASE/outcomes/recognition`) to decide which recognition outcomes to re-check (unterminated ones, and the last event date: newest `keyDates.lastEvent` among terminated ones). Any API error, timeout or malformed response fails the scraper run (and so the Step Function, which alerts); it falls back to its 2014 start date only when the API answers with no outcomes. Vercel's firewall (Bot Protection, rate limits) challenges non-browser clients with a 429, so the scraper sends an `x-cac-scraper-key` header (value in the `cac-api-bypass-key` secret, named by `API_BYPASS_SECRET`) that a Bypass rule at the top of the firewall lets through. That creates a **feedback loop**: indexed `display` shape must stay compatible with what `UpdatedRecognitionOutcomesSpider` expects (`reference`, `cacUrl`, `keyDates.lastEvent`), and the API must keep accepting the query params it sends (`state`, `sort=lastEvent-desc`, `events.date.from`).

Orchestration: AWS Step Functions (`recognition-pipeline`, `terraform/state-machine/recognition-pipeline.asl.json`, schedule `check-recognition`). Scheduled runs pass `{"indexSuffix": "1012"}` so production uses suffixed indices (`recognition-raw-1012`, etc.).

## Webapp and the document store

The webapp is a **Next.js** app (`webapp/`) hosted on **Vercel**. It does not call the pipeline Lambdas. All search and browse behaviour goes **directly to OpenSearch** (Bonsai-hosted cluster) — the “document server” in production.

### Connection and configuration

Server-side code uses `@opensearch-project/opensearch` (`webapp/src/lib/queries/client.ts`):

| Env var | Purpose |
|---------|---------|
| `OPENSEARCH_ENDPOINT` | Cluster URL (same Bonsai host as the pipeline) |
| `OPENSEARCH_CREDENTIALS_SECRET` | AWS Secrets Manager ARN; JSON `{username, password}` |
| `RECOGNITION_INDEX` | Index to query (e.g. `recognition-indexed` or `recognition-indexed-1012`) |
| `ACCESS_INDEX` | Access outcomes index for `/access` (e.g. `access-indexed-1012`) |
| `AWS_REGION` / `AWS_ROLE_ARN` | Vercel OIDC → IAM role for Secrets Manager access |

Terraform sets these on the Vercel project (`terraform/vercel.tf`). It also owns the project's whole firewall (`vercel_firewall_config`): a rule added in the Vercel dashboard is removed by the next `terraform apply` unless it is copied into `vercel.tf`. The recognition scraper's Bypass rule must stay first. Queries run only in **server components** and route handlers (`import "server-only"`), with results cached via Next.js `"use cache"` + `cacheLife("hours")` (per server instance; never `"use cache: remote"`, whose shared Vercel cache is too expensive).

The webapp reads **only the indexed indices**: `RECOGNITION_INDEX` for recognition outcomes and `ACCESS_INDEX` for `/access`. It never touches the raw or augmented indices, or `companies`. Those are pipeline-internal; each indexer’s job is to denormalise everything the UI needs into its `*-indexed` index.

### What each stored document contains

Each recognition outcome document in `recognition-indexed` is a multi-view record built by `transform_for_index()`. The webapp uses different slices for different jobs:

| Slice | Indexed? | Webapp use |
|-------|----------|------------|
| `display` | No (`enabled: false`) | **Primary read model** — returned to React as `RecognitionOutcome` |
| `filter.*` | Yes (flat dotted keys) | Query filters, sorting, dashboard metrics |
| `facet.*` | Yes (JSON-string values) | Sidebar facet counts and histograms |
| `full_text` | Yes | Free-text search (`match` on user `query` param) |
| `documents.*` | Copied into `full_text` only | Not returned to the UI; powers full-text search over decision bodies |

### The `display` object (`RecognitionOutcome`)

TypeScript contract: `webapp/src/lib/types.ts` `RecognitionOutcome`. This must match `transform_for_index()`’s `display` block. Fields the UI renders:

- **Identity:** `title`, `reference`, `cacUrl`, `lastUpdated`
- **Status:** `state` (`{value, label}`), derived from the event state machine
- **Parties:** `parties.unions` and `parties.employer` (parsed from the title). The employer is an object: `name` as in this title, `id` (its company record's slug, only when identified), and the record's `type`, `number`, `registeredName` (only where it really differs from `name`), `subtype` and `sics`. Every key is always present, null (or `[]`) where it doesn't apply, including when there is no record. Access outcomes' employers are `{id: null, name}`.
- **Bargaining unit:** optional `bargainingUnit` (size, membership, description, locations, petitionSignatures)
- **Ballot:** optional `ballot` (turnout, eligible, inFavor/against/spoiled breakdowns)
- **Timeline:** `events[]` — `{type: {value, label}, date, description?, sourceDocumentUrl?}`
- **Derived dates:** `keyDates` (applicationReceived, outcomeConcluded, methodAgreed)
- **Derived durations:** `durations.overall` / `durations.acceptance` (seconds + `eq` | `gte` relation)

`RecognitionCard` (`webapp/src/components/recognition-card/`) is the main consumer. It is built on the shared `OutcomeCard` shell (`webapp/src/components/outcome-card/`: header with an optional badge after the title, timeline, details slot, debug view), which `AccessCard` also uses. Cards never build their own links: the page passes `hrefs` (`OutcomeHrefs` / `RecognitionHrefs`, `lib/outcome-hrefs.ts`), so a card links within the tab showing it (on All, recognition-only filters such as SIC section open `/recognition`). With `?debug=1`, it shows the raw `display` JSON.

### How the webapp queries OpenSearch

All query builders live in `webapp/src/lib/queries/`.

**Search results** — `getRecognitionOutcomes()` (`recognition.ts`):

- `_source: ["display"]` — only the UI payload is fetched
- `bool.should`: `match` on `full_text` if `query` param set, else `match_all`
- `bool.filter`: from `getFilters()` in `common.ts` — each URL search param maps to a `filter.<field>` path (e.g. `state` → `filter.state`, `parties.unions` → `filter.parties.unions`)
- Sort keys map to `filter.*` fields (`filter.lastUpdated`, `filter.keyDates.applicationReceived`, etc.)

**Facets** — `getRecognitionFacets()` (`recognition.ts`; shared bucket helpers in `facets.ts`):

- `size: 0` search with aggregations on `facet.parties.unions`, `facet.state`, `facet.events.type`, `facet.bargainingUnit.size`
- Facet bucket keys are JSON strings (from pipeline `flatten_facets()`); `getFacetProps()` parses them back to `{value, label?}`

**Dashboard** — `dashboard.ts`:

- Mostly aggregation-only requests on `facet.*` and `filter.*`
- One exception: bargaining-unit vs turnout scatter plot fetches partial `_source` (`display.bargainingUnit.size`, `display.ballot.turnoutPercent`, etc.) from up to 1000 ballot-held outcomes

**URL ↔ filter mapping** — `webapp/src/lib/search-params.ts` defines every accepted query param; `util.ts` `recognitionParamsToOptions()` bridges params to `GetOutcomesOptions`. Adding a new user-facing filter requires a search param, a `getFilters()` clause, a `filter.*` field in the indexed mapping, and a value in `transform_for_index()`.

**Employer filters** follow [RFC 037](https://github.com/wellcomecollection/docs/tree/main/rfcs/037-api-faceting-principles): a filter is named by the display path of the object it filters, and an id filter doesn't name the id. So `parties.employer=<slug>` filters identified employers by id (`filter.parties.employer.id`, an exception to the `param → filter.<param>` rule), and `parties.employer.name=<text>` is a text match on names. Cards link identified employers by id and the rest (unidentified, no record, access outcomes) by name (`employerFilter`, `lib/company.ts`), so an id filter shows no access outcomes. The record's attributes filter as `parties.employer.type`, `parties.employer.sics.section` and `parties.employer.sics.code` (recognition only). Applied id filters show the employer's name, like other facet labels: `facet.parties.employer.id` holds `{value: id, label: title name}`, read by `employerLabelsAgg` in each facets request.

### Public API (`/api/outcomes`)

Three route handlers (`webapp/src/app/api/outcomes/`) return the same envelope, built by `outcomesEnvelope()` (`lib/api/envelope.ts`; 15 per page, page links stay on the route called):

```json
{
  "totalResults": 1234,
  "nextPage": "https://…/api/outcomes/recognition?page=2&…",
  "previousPage": null,
  "outcomes": [ /* display objects */ ]
}
```

| Route | Params | Items |
|-------|--------|-------|
| `/api/outcomes/recognition` | `recognitionSearchParamsParser` | `RecognitionOutcome` (`getRecognitionOutcomes`) |
| `/api/outcomes/access` | `accessSearchParamsParser` | `AccessOutcome` (`getAccessOutcomes`) |
| `/api/outcomes` | `outcomesSearchParamsParser`: `query`, `page`, `sort` (relevance, `applicationDate`, `lastEvent`: the fields both indices have, so the same fields as the Recognition tab's sorts), `parties.unions`, `parties.employer`, `parties.employer.name`, `reference`, `debug` | `Outcome`: the `display` object plus `outcomeType` |

`/api/outcomes` searches both indexed indices in one request (`getOutcomes`, `lib/queries/outcomes.ts`, `dfs_query_then_fetch` so relevance is comparable) and labels each hit from its `_index` prefix (`outcomeTypeOfIndex`). Any other param or sort, or a page below 1, is a 400 naming it (`outcomesParamsError`, checked before nuqs parsing, which would silently fall back to defaults).

This API is consumed by:

1. **The search UI** (could call it client-side; currently uses the same query functions server-side, directly on pages)
2. **The scraper Lambda** (`API_BASE` → `https://<vercel-domain>/api`, calling `/outcomes/recognition`) for incremental re-scraping. Calling the bare `/api/outcomes` with its recognition-only params gets a 400, so a scraper on the wrong route fails loudly

Fields the scraper depends on from each recognition outcome in `/api/outcomes/recognition`'s response: `reference`, `cacUrl`, and `keyDates.lastEvent`, plus the top-level `nextPage`. It also relies on the `state`, `sort=lastEvent-desc` and `events.date.from` query params. Breaking or renaming these breaks incremental scraping.

### Pages

The three search pages are tabs: **All · Recognition · Access** (navigation links styled with the shadcn tab classes, not ARIA tabs, since each tab is a page: `components/search/OutcomeTabs.tsx`), above the one search form and always its width. Each tab shows its count for the current search, taken from the page's facets request: every facets request runs on both indices, split by a `terms` aggregation on `_index` (`byKindAgg` / `kindBucketsOf` in `lib/queries/common.ts`). In each kind's bucket, a filter aggregation with the page's filters gives that tab's count. On Recognition and Access, the facets are read from that page's own kind's bucket. Bonsai can aggregate on `_index` but matches nothing when a query filters on it, so never filter on `_index`. A recognition-only filter (such as Status) brings the Access count to 0. The list searches stay on one index. Switching tabs keeps only `query`, `parties.unions`, `parties.employer`, `parties.employer.name` and `reference` (`tabUrl`, `lib/outcome-tabs.ts`). The three pages live in the `app/(search)/` route group, whose layout renders `TabbedSearchHeader` (title, tabs, form submitting to the current tab) once, so it stays mounted when switching tabs and only the page below reloads (`(search)/loading.tsx` is the results skeleton). Each page hands its counts to the header with `ReportOutcomeCounts` (`components/search/OutcomeCounts.tsx`); the tabs keep the last counts while the next page loads, dimmed if they were for a different search. A clicked tab shows as active at once (`useOptimistic` around `router.push` in `OutcomeTabs`), and the current page stays until the next one is ready. The root layout has only the navbar (Documentation, Dashboard); the docs render `SearchHeader` without tabs. The dashboard has its own tabs, **Recognition · Access** with no All tab (`components/dashboard/DashboardTabs.tsx`, reusing `OutcomeTabs` with a `tabs` subset), below `SearchHeader` in `app/dashboard/layout.tsx`. Panels and cards are shared between tabs: `ApplicationsPerUnionPanel` and `ApplicationsReceivedPerMonthPanel` (`components/dashboard/dashboard-charts.tsx`) take any data with the field they chart, and the stat cards are `CountCard` / `DurationCard` (`StatCards.tsx`). State colours live only in `components/dashboard/state-colors.ts` (chart config and text classes). Access outcomes have no decisions yet, so every one counts as pending. Pages ignore params they don't use; there are no redirects for old links.

| Route | Data source |
|-------|-------------|
| `/` (All) | `getOutcomes` + `getOutcomesFacets` (unions only, both indices); cards carry a type `Badge` |
| `/recognition` | `getRecognitionOutcomes` + `getRecognitionFacets` on `RECOGNITION_INDEX` |
| `/access` | `getAccessOutcomes` + `getAccessFacets` (`lib/queries/access.ts`) on `ACCESS_INDEX` |
| `/dashboard` (Recognition tab) | `dashboard.ts` `getAllDashboardData` on `RECOGNITION_INDEX` |
| `/dashboard/access` (Access tab) | `dashboard.ts` `getAccessDashboardData` on `ACCESS_INDEX`: application and pending counts, average pending duration, applications per union, applications per month |
| `/docs/*` | Static MDX; no OpenSearch |

## OpenSearch indices

All pipeline indices use `"dynamic": "strict"`. **Adding a field without updating the mapping will fail writes.**

| Index | Written by | Pydantic / schema source | Mapping source |
|-------|-----------|--------------------------|----------------|
| `recognition-raw[-suffix]` | Recognition scraper | `DecisionRaw` | `decision_raw_mapping` in `pipeline/src/pipeline/types/decisions.py` |
| `recognition-augmented[-suffix]` | Recognition augmenter | `DecisionAugmented` (discriminated union) | `decision_augmented_mapping` in same file |
| `companies[-suffix]` | Company disambiguator | `CompanyRecord` | `pipeline/index_mappings/companies.json` |
| `recognition-withdrawals` | Manual / test data only | Same as augmented | Same as `decision_augmented_mapping` |
| `recognition-indexed[-suffix]` | Recognition indexer | Built by `transform_for_index()` | `pipeline/index_mappings/recognition_indexed.json` |
| `access-raw[-suffix]` | Access scraper | `AccessDecisionRaw` | `access_decision_raw_mapping` in `pipeline/src/pipeline/access/types.py` |
| `access-augmented[-suffix]` | Access augmenter | `AccessDecisionAugmented` | `access_decision_augmented_mapping` in same file |
| `access-indexed[-suffix]` | Access indexer | Built by `access/transform.py` `transform_for_index()` | `pipeline/index_mappings/access_indexed.json` |

**Index suffix propagation:** `lambdas/__init__.py` `destination_index()` copies the suffix from `recognition-*` and `access-*` source indices onto destination namespaces (`recognition-augmented-1012`, `access-indexed-1012`, etc.).

**Document IDs:**
- Per-decision: `{reference}:{document_type}` (e.g. `TUR1/0123/24:acceptance_decision`)
- Per-outcome (indexed): `reference` string (e.g. `TUR1/0123/24`)
- Company record: its slug (`company_disambiguator/records.py` `slugify`)

## Access outcomes

The second kind of outcome, alongside recognition outcomes, published from 2026 under the "Right of Access" heading of each yearly CAC outcomes collection. References look like `FTA/01/2026`. Not to be confused with `access_decision_or_dispute`, which is about access during a recognition ballot: all code calls these `access` (`access-*` indices, `pipeline/src/pipeline/access/`, `Access*` types).

It is a parallel, deliberately uncoupled pipeline. Recognition code never imports from `pipeline/src/pipeline/access/`. Both share only small helpers (`spider/govuk.py`, `get_parties`, `flatten_facets`, `extract_date`, `DateOnly`, `map_doc`, `lambdas/scraping.py`).

```
GOV.UK #right-of-access sections (2026+)
    → access_scraper   → access-raw[-suffix]        (AccessDecisionRaw)
    → access_augmenter → access-augmented[-suffix]  (received date: "received on …", no LLM yet)
    → access_indexer   → access-indexed[-suffix]    (display / filter / facet, ID = reference)
```

- The only document type so far is `application_received` (attachment title "Application Progress"). Unknown attachment titles are logged and skipped.
- The scraper fetches access outcomes listed since the newest `filter.lastUpdated` in `access-indexed` (its last event), falling back to 2026-01-01. `forceLastEvent` overrides this. It does not call the webapp API.
- There is no state machine and no company disambiguation. Events: `application_received` only (`access/events.py`). `keyDates.lastEvent` is the newest event's date, as in recognition outcomes, so All can sort both kinds on it.
- Parties are copied into `full_text`, because the document text is boilerplate.
- Orchestrated by its own Step Function, `access-pipeline` (`terraform/state-machine/access-pipeline.asl.json`): Scraper → distributed Map → Augmenter → Indexer, with no disambiguation branch. It runs on its own schedule (`check-access`), with the same cron and `{"indexSuffix": "1012"}` as recognition. Failures alert through the same SNS topic.
- The Lambdas are `pipeline-access-{scraper,augmenter,indexer}` (`terraform/pipeline.tf`), built from the same image. CI updates them alongside the others (`.github/workflows/pipeline.yml`, `gha.tf`).
- The webapp lists access outcomes at `/access` (`webapp/src/app/(search)/access/page.tsx`), reading `ACCESS_INDEX` (`access-indexed-1012` on Vercel). It must match `display` from `access/transform.py`: TypeScript `AccessOutcome` in `webapp/src/lib/types.ts`. Its search params (`accessSearchParamsParser` in `search-params.ts`) are built from the same parser definitions as recognition: query, page, sort (relevance or application date), `parties.unions`, `parties.employer`, `parties.employer.name`, reference and debug. Query, filter and sort helpers are shared through `lib/queries/common.ts` (`searchOutcomes`/`searchOutcomeHits`, `getFilters`, `getQuery`). Its tab's search form keeps searches on `/access`.

## Step Functions: Lambda payloads and handoffs

### Scraper → Map

**Input:** `RecognitionScraperEvent` (`pipeline/src/lambdas/recognition_scraper.py`)

```json
{
  "indexSuffix": "1012",
  "limitItems": null,
  "forceLastEvent": null,
  "redrive": { "complete": false, "augment": true, "ids": ["..."] }
}
```

**Output:** array of document refs — one per scraped decision:

```json
{ "_id": "TUR1/0123/24:acceptance_decision", "_index": "recognition-raw-1012" }
```

Redrive mode may add `"passthrough": true` to skip re-augmentation (updates destination with empty doc, then runs `result_transform` on existing augmented doc).

### Map item → Augmenter

**Input:** `{"ref": <DocumentRef>}`

**Output:**

```json
{
  "ref": { "_id": "...", "_index": "recognition-augmented-1012", "passthrough": false },
  "name": "...",
  "unions": ["..."],
  "application_date": "...",
  "bargaining_unit": "...",
  "locations": ["..."]
}
```

Extra top-level fields (`name`, `unions`, etc.) are only present for `acceptance_decision` documents — produced by `recognition_augmenter.transform_for_next_step`. The Step Function routes to Company Disambiguator when `_id` contains `acceptance_decision`.

### Augmenter → Company Disambiguator (acceptance only)

**Input:** fields from augmenter output (built by `pipeline/disambiguation_request.py`), plus the augmented decision's `ref`:

```json
{
  "name": "Employer Ltd",
  "unions": ["Unite"],
  "application_date": "2024-01-15",
  "bargaining_unit": "...",
  "locations": ["..."],
  "ref": { "_id": "TUR1/0123/24:acceptance_decision", "_index": "recognition-augmented-1012" },
  "force": false
}
```

Model: `CompanyDisambiguatorEvent` (`lambdas/company_disambiguator.py`). The flow is `company_disambiguator/disambiguate.py` `link_company`: a decision that already has a `company` keeps it unless `force`; otherwise it disambiguates (at most two Companies House searches, the cleaned name then the model's suggestion), finds or creates the record (`store.py`), and writes the slug onto the decision.

**Output:** `{"ref": <the decision's ref>, "company": "<slug>"}` (the state machine passes the augmenter's `ref` on to the indexer itself).

### Augmenter / Disambiguator → Indexer

**Input:** `{"ref": <DocumentRef>}` pointing at an augmented decision index.

Indexer merges **all decisions sharing the same outcome `reference`** from `recognition-augmented[-suffix]` plus `recognition-withdrawals`, attaches the company record the acceptance decision's `company` links to, validates as `RecognitionOutcome`, then writes to `recognition-indexed[-suffix]`.

## Schema layers (update all relevant layers)

Contracts are duplicated across several representations. When changing a field, trace it through every layer it touches.

### 1. BAML (`pipeline/baml_src/*.baml`)

Source of truth for **LLM-extracted decision fields**. Defines classes like `AcceptanceDecision`, `RecognitionDecision`, enums (`FormOfBallot`, `RejectionReason`), shared `BargainingUnit`.

After editing BAML, regenerate the Python client (project uses `baml-py`):

```bash
cd pipeline && uv run baml-cli generate
```

Generated types land in `baml_client/types` (imported as `baml_client.types` in Python).

### 2. Python Pydantic models

| Model | File | Purpose |
|-------|------|---------|
| `DocumentType` | `pipeline/src/pipeline/types/documents.py` | Enum of decision kinds; keys in `RecognitionOutcome.documents` / `extracted_data` |
| `DecisionRaw` | `pipeline/src/pipeline/types/decisions.py` | Scraped document before LLM |
| `DecisionAugmented*` | same | Per-type augmented docs; `extracted_data` typed from BAML |
| `RecognitionOutcome` | `pipeline/src/pipeline/types/recognition_outcome.py` | Merged per-outcome view before indexing |
| `DisambiguateCompanyRequest` | `company_disambiguator/records.py` | What the disambiguator is given |
| `CompanyRecord` | `company_disambiguator/records.py` | One employer's legal identity, in `companies` |
| `Event` / `EventType` / `OutcomeState` | `pipeline/src/pipeline/transforms/model.py` | Event timeline & state machine |

`DecisionAugmented` is a **discriminated union on `document_type`**. New document types need: enum value, BAML extractor, augmented subclass, mapping fragment, `augmentation.get_extracted_data` case, `events_from_decision` handlers, and usually updates to `document_classifier.py` title map.

### 3. OpenSearch mappings

**Inline Python dicts** (raw & augmented): `decision_raw_mapping`, `decision_augmented_mapping`, and per-type `*_mapping` dicts in `decisions.py`. Augmented `extracted_data` merges all per-type property dicts into one object (fields from different types coexist in the mapping).

**JSON files** (indexed & companies): `pipeline/index_mappings/`. The indexed mapping defines:
- `documents.*` — raw text per decision type (`full_text` for search)
- `display` — `enabled: false`; full UI payload (camelCase)
- `filter.*` — flat fields for queries/sorts (dot-separated keys, camelCase leaf names)
- `facet.*` — JSON-stringified facet values for aggregations

`transform_for_index()` in `pipeline/src/pipeline/transforms/__init__.py` is the **single builder** for indexed documents. It defines the contract between pipeline and webapp.

### 4. TypeScript (`webapp/src/lib/types.ts`)

`RecognitionOutcome`, `RecognitionEvent`, `RecognitionEventType`, `RecognitionState`, etc. must mirror `display` from `transform_for_index()`.

**Naming:** Pipeline internals use `snake_case`; indexed `display` / `filter` / API JSON use `camelCase`. Company fields: pipeline `CompanyRecord` uses `label`, `registered_name`, `companies_house_number`, `industrial_classifications`; indexed `display.parties.employer` uses `id` (the slug), `registeredName`, `number`, `sics`, plus `name` (the employer as named in this outcome's title).

### 5. Webapp queries (`webapp/src/lib/queries/`)

See **Webapp and the document store** above for the full picture. In short:

- `common.ts` — filters target `filter.<field>` paths; must match `recognition_indexed.json` `filter` properties
- `recognition.ts` — `_source: ["display"]`; returns `hit._source.display` as `RecognitionOutcome`; recognition facets
- `facets.ts` (shared bucket helpers) / `dashboard.ts` — aggregations on `facet.*` and `filter.*` fields

Changing a filterable or facetable field requires updates to **mapping**, **`transform_for_index` `filter`/`facet`**, and **query code**.

## Event & state machine contract

Decisions → events: `events_from_decision.py` (plum dispatch per `DocumentType`).

Events → state: `events_machine.py` transitions on `EventType` / `OutcomeState`.

`EventType` values in Python (`transforms/model.py`) must match `eventTypes` in `webapp/src/lib/types.ts` (string values, not labels).

Invalid event sequences raise `InvalidEventError`; indexer skips the outcome (`transform_if_possible` returns `None`).

## Document type reference

`DocumentType` (`documents.py`) drives scraping classification, augmentation routing, merge keys, and indexed `documents` map keys.

Notable cases:
- `derecognition_decision` — scraped but skipped; augmenter passes through raw
- `access_decision_or_dispute` — multiple GOV.UK titles map here
- `method_agreed` / `application_withdrawn` — boilerplate content; date extraction only
- `nullification_decision` — indexed, no extraction

Classifier title → type map: `pipeline/src/pipeline/transforms/document_classifier.py`.

## Company disambiguation contract

Request fields (from acceptance decision + parsed outcome title):

| Field | Source |
|-------|--------|
| `name` | Employer from `get_parties(outcome_title)` |
| `unions` | Unions from same |
| `application_date` | `extracted_data.decision_date` on acceptance |
| `bargaining_unit` | `extracted_data.bargaining_unit.description` |
| `locations` | `extracted_data.bargaining_unit.locations` |

**Canonical company records.** One record per employer's legal identity in `companies[-suffix]` (suffixed like the recognition indices, from the decision's index; `index_mappings/companies.json`, model `CompanyRecord` in `company_disambiguator/records.py`), keyed by a readable slug (`slugify` of the registered name, or of the title's employer for an unidentified employer, so unidentified names with the same slug share a record). A record holds what Companies House gives at creation (registered name, previous names, SIC codes, guessed when there are none) and the first title's employer as `label`; it is never updated. Records never list outcomes: the outcome points at its record through `company` (a slug) on its `acceptance_decision` in `recognition-augmented`. The disambiguator writes it; the augmenter's model has no such field, so re-augmenting (including the scheduled re-scrapes of every open outcome) keeps the link and costs no disambiguation. Only `force` (`scripts/reindex_companies.py '<query>'`) disambiguates a linked decision again; then redrive those outcomes with `--no-augment`. The indexer copies the record into `display.parties.employer`; a link to a missing record leaves the outcome's employer without one. There are no hand corrections. To rebuild records (they go stale), delete `companies-<suffix>`, then force every acceptance decision again: `reindex_companies.py '{"match_all":{}}'`, which costs 1–2 LLM calls and up to two Companies House searches per outcome.

## Checklist: changing a schema field

Use this when adding, renaming, or retyping data that crosses service boundaries.

1. **Identify the field's stage** — raw scrape, LLM extraction, merge (`RecognitionOutcome`), index transform (`display`/`filter`/`facet`), or webapp-only.
2. **BAML** — if extracted by LLM, edit `.baml`, run `uv run baml-cli generate` (from `pipeline/`), update evals in `pipeline/test/evals/llm_extractors/`.
3. **Pydantic** — update `DecisionAugmented*` subclass and/or `RecognitionOutcome`; update `decision_augmented_mapping` (or `decision_raw_mapping`).
4. **Extraction routing** — `augmentation.py` `get_extracted_data` match arms.
5. **Events** — if the field affects timeline/state, update `events_from_decision.py` and possibly `events_machine.py`.
6. **Index transform** — `transform_for_index()` and helpers (`get_bargaining_unit`, `get_ballot_result`, etc.).
7. **OpenSearch mapping** — `recognition_indexed.json` (and JSON mapping files if disambiguation-related).
8. **TypeScript** — `webapp/src/lib/types.ts` and any components assuming the shape.
9. **Queries** — `common.ts` filters, `recognition.ts` facets, `dashboard.ts` if searchable/filterable/facet-able.
10. **Step Functions** — only if lambda I/O shape changes (rare; augmenter → disambiguator is the main handoff).
11. **Tests** — unit/integration: `pipeline/test/unit_integration/`; e2e lambdas: `pipeline/test/e2e/`; LLM evals for BAML changes.
12. **Re-index** — strict mappings and merged outcomes mean production data may need a pipeline re-run or redrive after schema changes.

**Renaming indices without re-running the pipeline:** `pipeline/scripts/migrate_recognition_indices.py` (logic in `pipeline/src/pipeline/migrations/recognition_indices.py`) copies `outcomes-*-1012` and `application-withdrawals` to their `recognition-*` names with `_clone` (`--method reindex` as fallback). Bonsai refuses both, so production needs `--method copy`, which scrolls and bulk-writes from your machine. It was run on 2026-12-19, so the `recognition-*-1012` indices exist and the old ones are read-only. It is a dry run by default (prints the plan and equivalent REST commands); `--apply` copies; re-runs skip completed pairs; it never deletes the old indices. A destination that already exists with a different document count is an error: delete it and re-run.

Cutover order for the rename (the user deploys): (1) run the migration, dry run then `--apply` (cloning makes the old indices read-only, so the old pipeline fails loudly from here on while the old webapp keeps reading `outcomes-indexed-1012`); (2) `terraform apply`, so the new Lambdas, Step Function, schedule and `RECOGNITION_INDEX` exist before any code needs them (this deletes the old Lambdas' and Step Function's CloudWatch log groups, which only keep 3 days of logs anyway: read anything you need from them first); (3) merge, so CI updates the new Lambdas and Vercel builds with `RECOGNITION_INDEX` set (the webapp build fails if it is missing); (4) check the next scheduled run; (5) delete the old indices. Applying Terraform before migrating would let the new scraper create an empty `recognition-raw-1012` and block the migration; merging before applying fails CI (unknown functions) and the Vercel build.

## Strict mapping gotchas

- `ensure_index_mapping()` creates or **put_mapping** updates indices; it cannot remove fields.
- Indexed `display` is not indexed (`enabled: false`) but is the webapp's read model — shape matters more than mapping there.
- `filter` and `facet` field paths use dots as literal key names (e.g. `filter.parties.unions`), not nested objects.
- `facet` values are JSON strings via `flatten_facets()` for aggregation stability.

## Local development & testing

**Python:** run all pipeline commands via [uv](https://docs.astral.sh/uv/) from `pipeline/` (matches CI in `.github/workflows/pipeline.yml`). Install deps first with `uv sync --locked --all-extras --dev`.

```bash
# Pipeline unit tests (from pipeline/)
uv run pytest test/unit_integration/

# Pipeline e2e tests — run from repo root; rebuild and restart containers every time
docker compose build
docker compose up -d
cd pipeline && uv run pytest test/e2e/

# Webapp (from webapp/)
npm run dev

# Webapp typecheck (matches Vercel/CI — run after query/dashboard changes)
npm run build
```

**Webapp TypeScript:** After editing `webapp/src/lib/queries/` (especially `dashboard.ts`), run `npm run build` from `webapp/` — do not rely on filtered `tsc` output (`| rg …`) or `|| echo OK`, which can miss errors. The `@opensearch-project/opensearch` SDK types for aggregation buckets (`StringTermsBucket`, `HistogramBucket`, etc.) do not include nested sub-aggregations. When parsing nested aggs, extend the bucket type explicitly (see `StringTermsBucketWithStates` in `dashboard.ts`), matching the sub-agg name in your query (`states`, `byDecision`, etc.). Use `stringTermsBuckets()` to normalise `buckets`, which the SDK types as an array or keyed record.

E2E tests invoke the pipeline Lambdas over HTTP (recognition_scraper 9000, recognition_augmenter 9001, recognition_indexer 9002, company_disambiguator 9003, access_scraper 9004, access_augmenter 9005, access_indexer 9006) plus OpenSearch (9200) and a fake GOV.UK/Companies House API (`pipeline/test/e2e/__init__.py`, `docker-compose.yml`). **`docker compose build` and `docker compose up -d` are required before each e2e run** — do not assume containers from a previous session are still valid.

Set `MOCK_LLM=1` on augmenter to use `mock_augmentation.py` instead of live Gemini calls (the compose file sets `MOCK_LLM=true` on augmenter and company_disambiguator already).

## Key files quick reference

| Concern | File |
|---------|------|
| Lambda shared I/O (`DocumentRef`, `map_doc`) | `pipeline/src/lambdas/__init__.py` |
| Step Function definition | `terraform/state-machine/recognition-pipeline.asl.json` (access: `access-pipeline.asl.json`) |
| Merge decisions → outcome | `pipeline/src/pipeline/decisions_to_recognition_outcomes.py` |
| Build indexed document | `pipeline/src/pipeline/transforms/__init__.py` `transform_for_index` |
| Scraper item shape | `pipeline/src/pipeline/spider/recognition_outcome_spider.py` |
| Webapp search API | `webapp/src/app/api/outcomes/route.ts` |
| Webapp OpenSearch reads | `webapp/src/lib/queries/recognition.ts` (access: `access.ts`; both kinds: `outcomes.ts`; shared search and the by-kind facet split for tab counts: `common.ts`) |
| Production index name | `RECOGNITION_INDEX` env on Vercel (typically `recognition-indexed-1012`) |

## Conventions

- **Python commands** — use `uv run …` from `pipeline/` (e.g. `uv run pytest`, `uv run baml-cli generate`), not bare `python`/`pytest`.
- **References** normalized via `normalize_reference()` (zero-pad TUR1 number segment).
- **Parties** parsed from outcome title: `"Union A, Union B & Employer Ltd"` → `{unions, employer}`.
- **Dates** in extracted data are strings as they appear in documents; event machine parses them with `dateutil`.
- Do not commit secrets; OpenSearch and API keys come from AWS Secrets Manager in Lambdas.
- Only create git commits when explicitly asked.
