"""Stand-ins for OpenSearch, Companies House and the BAML client in company tests."""

from opensearchpy.exceptions import ConflictError, NotFoundError


class FakeOpenSearch:
    """Enough of AsyncOpenSearch for the disambiguator: documents by index and ID,
    create conflicts and a term query."""

    def __init__(self):
        self.docs = {}  # (index, id) -> source

    async def get(self, index, id):
        if (index, id) not in self.docs:
            raise NotFoundError(404, "not_found", {})
        return {"_id": id, "_source": self.docs[(index, id)]}

    async def index(self, index, id, body, op_type=None, refresh=None):
        if op_type == "create" and (index, id) in self.docs:
            raise ConflictError(409, "version_conflict_engine_exception", {})
        self.docs[(index, id)] = body

    async def update(self, index, id, body, refresh=None):
        if (index, id) not in self.docs:
            raise NotFoundError(404, "document_missing_exception", {})
        self.docs[(index, id)] = {**self.docs[(index, id)], **body["doc"]}

    async def search(self, index, body):
        """Only the term query find_by_number sends."""
        [(field, value)] = body["query"]["term"].items()
        hits = [
            {"_id": id, "_source": source}
            for (i, id), source in self.docs.items()
            if i == index and source.get(field) == value
        ]
        return {"hits": {"hits": hits[: body["size"]]}}

    def source(self, index, id):
        return self.docs[(index, id)]


class FakeCompaniesHouse:
    def __init__(self, results):
        self.results = results
        self.queries = []

    async def search(self, q, items_per_page):
        self.queries.append((q, items_per_page))
        return self.results.get(q, [])


class FakeLLM:
    """Answers DisambiguateCompany with each of `answers` in turn."""

    def __init__(self, answers, guess=None):
        self.answers = list(answers)
        self.guess = guess
        self.calls = []

    async def DisambiguateCompany(self, **kwargs):
        self.calls.append(("DisambiguateCompany", kwargs))
        return self.answers.pop(0)

    async def GuessSicCodes(self, **kwargs):
        self.calls.append(("GuessSicCodes", kwargs))
        return self.guess
