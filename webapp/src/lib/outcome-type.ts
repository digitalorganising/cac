import type {
  AccessOutcome,
  Outcome,
  OutcomeType,
  RecognitionOutcome,
} from "./types";

/**
 * The kind of outcome stored in an index, from its name. Matches by prefix, so an
 * alias or suffix (recognition-indexed-1012) still works; anything else throws
 * rather than guess.
 */
export const outcomeTypeOfIndex = (index: string): OutcomeType => {
  if (index.startsWith("recognition-")) {
    return "recognition";
  }
  if (index.startsWith("access-")) {
    return "access";
  }
  throw new Error(`Not a recognition or access outcomes index: "${index}"`);
};

export const withOutcomeType = ({
  index,
  display,
}: {
  index: string;
  display: RecognitionOutcome | AccessOutcome;
}): Outcome =>
  ({ ...display, outcomeType: outcomeTypeOfIndex(index) }) as Outcome;
