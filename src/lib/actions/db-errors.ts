import "server-only";

import { fail, type ActionResult } from "@/lib/actions/result";

type DbError = { code?: string; message?: string; details?: string | null };

/**
 * Maps the database error contract (see the migrations' headers) to the
 * Server Action result codes. Never forwards database text to the browser
 * beyond the stable code and, for VALIDATION, the field name.
 */
export function failFromDb<T = never>(error: DbError): ActionResult<T> {
  switch (error.code) {
    case "28000":
    case "PGRST301": // JWT expired or invalid
      return fail("UNAUTHENTICATED");
    case "42501":
      return fail("FORBIDDEN");
    case "22023": {
      const field = error.details && /^[a-z_]+$/.test(error.details) ? error.details : undefined;
      return fail("VALIDATION", field ? { fieldErrors: { [field]: ["invalid"] } } : {});
    }
    case "P0002":
      return fail("NOT_FOUND");
    case "54000": // MUNA_ID_YEAR_LIMIT_REACHED (Q14)
      return fail("CONFLICT", { message: "MUNA_ID_YEAR_LIMIT_REACHED" });
    case "23505":
      return fail("CONFLICT");
    default:
      console.error("[db] unexpected error code:", error.code ?? "none");
      return fail("INTERNAL");
  }
}
