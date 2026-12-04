/**
 * Translation check (SRS W28, L-2).
 *
 * Compares messages/en.json and messages/fr.json and reports:
 *   - keys missing in one of the files
 *   - empty values
 *   - placeholders ({name}, {count}, ...) that differ between EN and FR
 *   - unbalanced { } braces (a broken ICU message)
 *
 * Run from the project root:  npm run check:translations
 * (Node 22.18+ runs TypeScript directly; otherwise use `npx tsx scripts/check-translations.mts`.)
 * Exits with code 1 when a problem is found, so it can run in CI.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type MessageTree = { [key: string]: string | MessageTree };

const LOCALES = ['en', 'fr'] as const;
const messagesDir = join(process.cwd(), 'messages');

function loadMessages(locale: string): MessageTree {
  const file = join(messagesDir, `${locale}.json`);
  return JSON.parse(readFileSync(file, 'utf8')) as MessageTree;
}

/** Turns { a: { b: "x" } } into Map { "a.b" => "x" }. */
function flatten(tree: MessageTree, prefix = '', out = new Map<string, string>()): Map<string, string> {
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      out.set(path, value);
    } else {
      flatten(value, path, out);
    }
  }
  return out;
}

/** Argument names used in an ICU message, e.g. "{count, plural, ...} {name}" -> ["count", "name"]. */
function placeholders(message: string): string[] {
  const names = new Set<string>();
  for (const match of message.matchAll(/\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*[,}]/g)) {
    const name = match[1];
    if (name !== undefined) names.add(name);
  }
  return [...names].sort();
}

function bracesBalanced(message: string): boolean {
  let depth = 0;
  for (const char of message) {
    if (char === '{') depth += 1;
    if (char === '}') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

const [baseLocale, otherLocale] = LOCALES;
const base = flatten(loadMessages(baseLocale));
const other = flatten(loadMessages(otherLocale));
const problems: string[] = [];

for (const key of base.keys()) {
  if (!other.has(key)) problems.push(`Missing in ${otherLocale}.json: ${key}`);
}
for (const key of other.keys()) {
  if (!base.has(key)) problems.push(`Missing in ${baseLocale}.json: ${key}`);
}

for (const [locale, messages] of [[baseLocale, base], [otherLocale, other]] as const) {
  for (const [key, value] of messages) {
    if (value.trim() === '') problems.push(`Empty value in ${locale}.json: ${key}`);
    if (!bracesBalanced(value)) problems.push(`Unbalanced { } in ${locale}.json: ${key}`);
  }
}

for (const [key, baseValue] of base) {
  const otherValue = other.get(key);
  if (otherValue === undefined) continue;
  const a = placeholders(baseValue).join(', ');
  const b = placeholders(otherValue).join(', ');
  if (a !== b) {
    problems.push(`Placeholders differ for ${key}: ${baseLocale} [${a}] vs ${otherLocale} [${b}]`);
  }
}

if (problems.length === 0) {
  console.log(`Translations OK: ${base.size} keys in ${LOCALES.join(' and ')}.`);
} else {
  console.error(`Found ${problems.length} translation problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exitCode = 1;
}
