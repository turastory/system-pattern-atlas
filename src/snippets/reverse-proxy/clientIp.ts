/**
 * The client address behind reverse proxies, read the way the backend can trust it.
 *
 * A backend behind a proxy sees the proxy as its TCP peer. The proxy passes the client address
 * in X-Forwarded-For (a de facto list, each proxy appends the address it saw) or in Forwarded
 * (RFC 7239, `for=...;proto=...;host=...` elements separated by commas). Any part of either
 * header can come from the client itself, so only the entries added by proxies you trust say
 * anything: count `trustedProxies` hops from the right, where the nearest proxy is the peer.
 * Never take the leftmost value for rate limits or access control.
 */

/**
 * The client address of a request that came through `trustedProxies` proxies (0 when clients
 * connect directly). `peer` is the TCP peer, `forwardedFor` the X-Forwarded-For value. With too
 * few entries it returns the leftmost address it has.
 */
export function clientIp(
  peer: string,
  forwardedFor: string | undefined,
  trustedProxies: number,
): string {
  const chain = (forwardedFor ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
  chain.push(peer);
  return chain[Math.max(0, chain.length - 1 - trustedProxies)]!;
}

export interface ForwardedElement {
  readonly for?: string;
  readonly by?: string;
  readonly proto?: string;
  readonly host?: string;
}

const PARAMETERS = new Set(["for", "by", "proto", "host"]);

/** Splits on `separator` outside double quotes. */
function splitOutsideQuotes(value: string, separator: string): string[] {
  const parts: string[] = [];
  let current = "";
  let isQuoted = false;
  for (const char of value) {
    if (char === '"') isQuoted = !isQuoted;
    if (char === separator && !isQuoted) {
      parts.push(current);
      current = "";
    } else current += char;
  }
  parts.push(current);
  return parts;
}

/**
 * Parses a Forwarded header (RFC 7239) into its elements, first proxy first. Parameter names are
 * case-insensitive; quoted values (an IPv6 address with a port: `for="[2001:db8::1]:4711"`) are
 * unquoted.
 */
export function parseForwarded(value: string): readonly ForwardedElement[] {
  return splitOutsideQuotes(value, ",")
    .map((element) => element.trim())
    .filter((element) => element !== "")
    .map((element) => {
      const pairs: [string, string][] = [];
      for (const pair of splitOutsideQuotes(element, ";")) {
        const at = pair.indexOf("=");
        if (at < 0) continue;
        const name = pair.slice(0, at).trim().toLowerCase();
        const raw = pair.slice(at + 1).trim();
        if (PARAMETERS.has(name))
          pairs.push([name, raw.startsWith('"') ? raw.slice(1, -1).replace(/\\(.)/g, "$1") : raw]);
      }
      return Object.fromEntries(pairs) as ForwardedElement;
    });
}
