import { outcomesParamsError } from "./outcomes-params";

const err = (qs: string) => outcomesParamsError(new URLSearchParams(qs));

test("only shared params are accepted", () => {
  expect(
    err("query=unite&page=2&sort=lastUpdated-desc&parties.employer=Tesco"),
  ).toBeNull();
  expect(err("state=closed&sort=lastEvent-desc")).toContain(
    "/api/outcomes/recognition",
  );
  expect(err("sort=lastEvent-desc")).toContain("lastEvent-desc");
  expect(err("toString=x")).toContain('"toString"');
});
