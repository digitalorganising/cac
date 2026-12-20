import { tabUrl } from "./outcome-tabs";

test("tab links keep only the shared params", () => {
  const params = {
    query: "drivers",
    "parties.unions": ["GMB"],
    page: 3,
    sort: "lastEvent-desc",
    state: ["closed"],
  };
  expect(tabUrl("access", params)).toBe(
    "/access?query=drivers&parties.unions=GMB",
  );
  expect(tabUrl("all", params)).toBe("/?query=drivers&parties.unions=GMB");
});
