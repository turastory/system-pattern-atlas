/**
 * Parse an HTTP/1.1 field section (the header lines after the start line) strictly, as RFC 9112
 * asks a server to, or with a chosen set of tolerances. Each tolerance accepts one sender mistake
 * that RFC 9112 names:
 *
 * - whitespace between the field name and the colon (section 5.1: a server MUST reject it)
 * - obsolete line folding (section 5.2: reject, or replace each fold with spaces)
 * - a bare LF as the line end (section 2.2: a recipient MAY accept it)
 * - Content-Length lines with different values (section 6.3: an unrecoverable error)
 *
 * A tolerant parser hides the sender's mistake, so the sender never learns of it. Two tolerant
 * parsers that resolve the same mistake differently read the same bytes as different messages.
 */
export type Mistake = "space-before-colon" | "obs-fold" | "bare-lf" | "conflicting-content-length";

export const MISTAKES: readonly Mistake[] = [
  "space-before-colon",
  "obs-fold",
  "bare-lf",
  "conflicting-content-length",
];

export interface Tolerance {
  readonly isSpaceBeforeColonAllowed: boolean;
  readonly isObsFoldAllowed: boolean;
  readonly isBareLfAllowed: boolean;
  /** What to do when Content-Length lines disagree. */
  readonly contentLength: "reject" | "first" | "last";
}

export const STRICT: Tolerance = {
  isSpaceBeforeColonAllowed: false,
  isObsFoldAllowed: false,
  isBareLfAllowed: false,
  contentLength: "reject",
};

export const LENIENT: Tolerance = {
  isSpaceBeforeColonAllowed: true,
  isObsFoldAllowed: true,
  isBareLfAllowed: true,
  contentLength: "first",
};

export interface Field {
  readonly name: string;
  readonly value: string;
}

export type ParseResult =
  | { readonly ok: true; readonly fields: Field[]; readonly contentLength: number | null }
  | { readonly ok: false; readonly mistake: Mistake | null; readonly detail: string };

const fail = (mistake: Mistake | null, detail: string): ParseResult => ({
  ok: false,
  mistake,
  detail,
});

/** Read a field section that ends with an empty line. */
export function parseFields(raw: string, t: Tolerance): ParseResult {
  const lines: string[] = [];
  let rest = raw;
  for (;;) {
    const end = rest.indexOf("\n");
    if (end < 0) return fail(null, "field section has no empty line at the end");
    let line = rest.slice(0, end);
    if (line.endsWith("\r")) line = line.slice(0, -1);
    else if (!t.isBareLfAllowed) return fail("bare-lf", `line ${JSON.stringify(line)}`);
    rest = rest.slice(end + 1);
    if (line === "") break;
    lines.push(line);
  }

  const fields: Field[] = [];
  for (const line of lines) {
    if (line.startsWith(" ") || line.startsWith("\t")) {
      const last = fields.at(-1);
      if (!t.isObsFoldAllowed || !last) return fail("obs-fold", `line ${JSON.stringify(line)}`);
      fields[fields.length - 1] = { name: last.name, value: `${last.value} ${line.trim()}` };
      continue;
    }
    const colon = line.indexOf(":");
    if (colon <= 0) return fail(null, `line ${JSON.stringify(line)}: no field name`);
    let name = line.slice(0, colon);
    if (name.trimEnd() !== name) {
      if (!t.isSpaceBeforeColonAllowed) return fail("space-before-colon", `field "${name}"`);
      name = name.trimEnd();
    }
    fields.push({ name, value: line.slice(colon + 1).trim() });
  }

  const lengths: number[] = [];
  for (const field of fields) {
    if (field.name.toLowerCase() !== "content-length") continue;
    if (!/^\d+$/.test(field.value)) return fail(null, `Content-Length "${field.value}"`);
    lengths.push(Number(field.value));
  }
  let contentLength = lengths[0] ?? null;
  if (lengths.some((n) => n !== lengths[0])) {
    if (t.contentLength === "reject")
      return fail("conflicting-content-length", `Content-Length ${lengths.join(", ")}`);
    if (t.contentLength === "last") contentLength = lengths.at(-1)!;
  }
  return { ok: true, fields, contentLength };
}
