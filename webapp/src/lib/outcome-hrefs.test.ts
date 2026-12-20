import { outcomesHrefs } from "./outcome-hrefs";

test("cards on All link within All, recognition-only filters go to /recognition", () => {
  const hrefs = outcomesHrefs({
    query: "x",
    page: 2,
    sort: "lastUpdated-desc",
    "parties.unions": [],
    "parties.employer": [],
    reference: null,
    debug: false,
  });
  expect(hrefs.filter("parties.unions", "GMB")).toMatch(/^\/\?/);
  expect(hrefs.filter("parties.unions", "GMB")).toContain("parties.unions=GMB");
  expect(hrefs.recognitionFilter("company.sics.section", "C")).toBe(
    "/recognition?query=x&company.sics.section=C",
  );
});
