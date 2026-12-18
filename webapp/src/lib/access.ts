import { AccessState } from "./types";

/**
 * The status of a access case. The only event so far is the application being
 * received, so every case is awaiting a decision. Move this into the pipeline's indexed
 * `display` once access cases get a state machine.
 */
export const getAccessState = (): AccessState => ({
  value: "pending_application_decision",
  label: "Pending application decision",
});
