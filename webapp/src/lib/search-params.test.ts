import { outcomesSearchParamsParser } from "./search-params";

test("a page below 1 falls back to the first page", () => {
  expect(outcomesSearchParamsParser.page.parseServerSide("0")).toBe(1);
});
