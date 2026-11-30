/** Abbreviations whose final dot never ends a sentence. Compared in lower case. */
const ABBREVIATIONS = new Set([
  "e.g.",
  "i.e.",
  "etc.",
  "vs.",
  "cf.",
  "approx.",
  "no.",
  "dr.",
  "mr.",
]);

/** Closing marks that belong to the sentence they end, such as `."` or `.)`. */
const CLOSERS = new Set(['"', "'", ")", "]", "”", "’", "」", "』"]);

function isSentenceEnd(text: string, index: number): boolean {
  const mark = text[index];
  if (mark !== "." && mark !== "!" && mark !== "?") return false;

  let end = index + 1;
  while (end < text.length && CLOSERS.has(text[end] ?? "")) end += 1;
  const after = text[end];
  // A sentence ends before whitespace only: "8.0.4" and "a.b" keep going.
  if (after === undefined || !/\s/.test(after)) return false;
  if (mark !== ".") return true;

  // An ellipsis ("SELECT ... FOR UPDATE") elides words inside a sentence.
  if (text[index - 1] === "." || text[index - 1] === "…") return false;
  const token =
    text
      .slice(0, index + 1)
      .split(/\s/)
      .pop() ?? "";
  if (ABBREVIATIONS.has(token.toLowerCase())) return false;
  // Version numbers and decimals ending in a dot ("MySQL 8.0.") read as one token.
  if (/\d\.\d+\.$/.test(token)) return false;
  // A Korean sentence may be followed by an identifier such as "autocommit".
  if (/[가-힣]/.test(text[index - 1] ?? "")) return true;
  // English sentences start with a capital, digit or quote; a lower-case word continues one.
  const next = text.slice(end).trimStart()[0] ?? "";
  if (/[a-z]/.test(next)) return false;
  return true;
}

/**
 * Splits a guidance item into its lead sentence and the detail after it (D-023). The lead is the
 * first sentence; the rest may be empty. Korean and English sentences end at `.`, `!` or `?`
 * followed by whitespace, except after common abbreviations and version numbers.
 */
export function splitLead(text: string): { readonly lead: string; readonly rest: string } {
  const value = text.trim();
  for (let index = 0; index < value.length; index += 1) {
    if (!isSentenceEnd(value, index)) continue;
    let end = index + 1;
    while (end < value.length && CLOSERS.has(value[end] ?? "")) end += 1;
    return { lead: value.slice(0, end), rest: value.slice(end).trim() };
  }
  return { lead: value, rest: "" };
}
