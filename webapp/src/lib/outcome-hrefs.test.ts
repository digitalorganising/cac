import { outcomesHrefs } from "./outcome-hrefs";

test("cards on All link within All, recognition-only filters go to /recognition", () => {
  const hrefs = outcomesHrefs({
    query: "x",
    page: 2,
    sort: "lastEvent-desc",
    "parties.unions": [],
    "parties.employer": [],
    "parties.employer.name": [],
    reference: null,
    debug: false,
  });
  expect(hrefs.filter("parties.unions", "GMB")).toMatch(/^\/\?/);
  expect(hrefs.filter("parties.unions", "GMB")).toContain("parties.unions=GMB");
  expect(hrefs.recognitionFilter("parties.employer.sics.section", "C")).toBe(
    "/recognition?query=x&parties.employer.sics.section=C",
  );
});
