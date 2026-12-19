import { outcomeTypeOfIndex } from "./outcome-type";

test("kind comes from the index prefix, and unknown indices throw", () => {
  expect(outcomeTypeOfIndex("recognition-indexed-1012")).toBe("recognition");
  expect(outcomeTypeOfIndex("access-indexed-1012")).toBe("access");
  expect(() => outcomeTypeOfIndex("accessible-indexed")).toThrow(
    "accessible-indexed",
  );
});
