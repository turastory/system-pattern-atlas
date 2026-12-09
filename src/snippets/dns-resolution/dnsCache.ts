/**
 * What a caching resolver and a stub resolver do with a name, as small pure functions.
 *
 * - DnsCache: keeps an answer for its TTL (RFC 1035 3.2.1) and a negative answer (NXDOMAIN)
 *   for negativeTtl() seconds, then forgets it so the next lookup asks upstream again.
 * - negativeTtl(): RFC 2308 section 5, the lesser of the SOA record's TTL and its MINIMUM field.
 * - searchCandidates(): the names a resolv.conf stub tries for one lookup. A name with fewer
 *   dots than `ndots` goes through the search list first; a name ending in a dot is tried as is.
 *
 * https://www.rfc-editor.org/rfc/rfc1035.html , https://www.rfc-editor.org/rfc/rfc2308.html
 * https://man7.org/linux/man-pages/man5/resolv.conf.5.html
 * The entry's scenes check negativeTtl() and searchCandidates() against runs recorded with
 * BIND 9.20, Unbound 1.26, Go 1.26 and glibc (research/verify/dns-resolution).
 */

export type Answer =
  | { readonly kind: "found"; readonly addresses: readonly string[] }
  | {
      readonly kind: "nxdomain";
    };

interface Entry {
  readonly answer: Answer;
  readonly expiresAtMs: number;
}

/** RFC 2308: a negative answer may be cached for min(SOA TTL, SOA MINIMUM) seconds. */
export function negativeTtl(soaTtlS: number, soaMinimumS: number): number {
  return Math.min(soaTtlS, soaMinimumS);
}

export class DnsCache {
  private readonly entries = new Map<string, Entry>();

  /** The cached answer for `name` at `nowMs`, or undefined when it is missing or expired. */
  get(name: string, nowMs: number): Answer | undefined {
    const entry = this.entries.get(name);
    if (!entry) return undefined;
    if (nowMs >= entry.expiresAtMs) {
      this.entries.delete(name);
      return undefined;
    }
    return entry.answer;
  }

  /** Seconds left before `name` expires, as dig shows it, or undefined. */
  ttlLeft(name: string, nowMs: number): number | undefined {
    const entry = this.entries.get(name);
    if (!entry || nowMs >= entry.expiresAtMs) return undefined;
    return Math.floor((entry.expiresAtMs - nowMs) / 1000);
  }

  putFound(name: string, addresses: readonly string[], ttlS: number, nowMs: number): void {
    this.entries.set(name, {
      answer: { kind: "found", addresses },
      expiresAtMs: nowMs + ttlS * 1000,
    });
  }

  putNxdomain(name: string, soaTtlS: number, soaMinimumS: number, nowMs: number): void {
    this.entries.set(name, {
      answer: { kind: "nxdomain" },
      expiresAtMs: nowMs + negativeTtl(soaTtlS, soaMinimumS) * 1000,
    });
  }
}

const absolute = (name: string) => (name.endsWith(".") ? name : `${name}.`);

/** Fully qualified names a stub resolver tries for `name`, in order, until one is found. */
export function searchCandidates(name: string, search: readonly string[], ndots: number): string[] {
  if (name.endsWith(".")) return [name];
  const withSearch = search.map((domain) => absolute(`${name}.${domain}`));
  const dots = name.split(".").length - 1;
  return dots >= ndots ? [absolute(name), ...withSearch] : [...withSearch, absolute(name)];
}
