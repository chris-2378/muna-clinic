/**
 * Shared result shape for Server Actions.
 *
 * PROPOSED CONTRACT, to be agreed with Nemia before the patient actions are
 * built (see docs/OPEN-QUESTIONS.md). Server Actions return this instead of
 * throwing, so screens can show a translated message for each `code`
 * (SRS L-2: no hard-coded text, so `code` is the stable key, not `message`).
 */
export type ActionErrorCode =
  | "UNAUTHENTICATED" // no session, or account deactivated
  | "FORBIDDEN" // role not allowed (FR-9.3)
  | "VALIDATION" // input failed validation; see fieldErrors
  | "NOT_FOUND"
  | "CONFLICT" // e.g. unique constraint
  | "INTERNAL";

export type ActionError = {
  code: ActionErrorCode;
  /** Developer-facing detail; not shown to users and never contains patient data. */
  message?: string;
  fieldErrors?: Record<string, string[]>;
};

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionError };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail<T = never>(
  code: ActionErrorCode,
  extra: Omit<ActionError, "code"> = {},
): ActionResult<T> {
  return { ok: false, error: { code, ...extra } };
}
