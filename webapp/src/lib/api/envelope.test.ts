import { outcomesEnvelope } from "./envelope";

test("page links stay on the called route with its params", () => {
  const url = new URL(
    "https://cac.test/api/outcomes/recognition?state=closed&sort=lastEvent-desc&page=2",
  );
  const e = outcomesEnvelope({ url, page: 2, total: 40, items: [] });
  const next = new URL(e.nextPage!);
  expect(next.pathname).toBe("/api/outcomes/recognition");
  expect(Object.fromEntries(next.searchParams)).toEqual({
    state: "closed",
    sort: "lastEvent-desc",
    page: "3",
  });
  expect(
    outcomesEnvelope({ url, page: 3, total: 40, items: [] }).nextPage,
  ).toBeNull();
});
