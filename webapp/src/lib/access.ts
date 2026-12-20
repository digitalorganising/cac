import { AccessState } from "./types";

/**
 * The status of an access outcome. The only event so far is the application being
 * received, so every one is awaiting a decision. Move this into the pipeline's indexed
 * `display` once access outcomes get a state machine.
 */
export const getAccessState = (): AccessState => ({
  value: "pending_application_decision",
  label: "Pending application decision",
});
