import { outcomesParamsError } from "./outcomes-params";

const err = (qs: string) => outcomesParamsError(new URLSearchParams(qs));

test("only shared params are accepted", () => {
  expect(
    err("query=unite&page=2&sort=lastEvent-desc&parties.employer=Tesco"),
  ).toBeNull();
  expect(err("state=closed&sort=lastEvent-desc")).toContain(
    "/api/outcomes/recognition",
  );
  expect(err("sort=concludedDate-desc")).toContain("concludedDate-desc");
  expect(err("toString=x")).toContain('"toString"');
});
