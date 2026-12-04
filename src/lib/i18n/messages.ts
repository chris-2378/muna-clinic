import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";

/**
 * EN/FR messages (L-2: no hard-coded UI text). The JSON files use the same
 * nested shape and {placeholder} syntax as next-intl, so Nemia can switch to
 * next-intl later without rewriting them. FR wording to be reviewed by the
 * team (Eugene/clinic).
 */
export type Locale = "en" | "fr";
export const LOCALES: readonly Locale[] = ["en", "fr"];
export type Messages = typeof en;

const ALL: Record<Locale, Messages> = { en, fr };

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "fr";
}

export function getMessages(locale: Locale): Messages {
  return ALL[locale] ?? en;
}

/** Dotted keys of the message tree, e.g. "patients.title". */
type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
export type MessageKey = Leaves<Messages>;

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function createTranslator(messages: Messages): Translate {
  return (key, vars) => {
    let node: unknown = messages;
    for (const part of key.split(".")) node = (node as Record<string, unknown> | undefined)?.[part];
    let text = typeof node === "string" ? node : key;
    if (vars) for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v));
    return text;
  };
}

/** Language cookie for the login page (before the profile is known). */
export const LOCALE_COOKIE = "muna_lang";
