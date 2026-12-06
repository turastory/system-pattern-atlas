/**
 * Which version a user gets, computed the way nginx split_clients does it: MurmurHash2 of the key
 * (src/core/ngx_murmurhash.c), and each percentage owning a slice of the 32-bit hash range in
 * order (src/http/modules/ngx_http_split_clients_module.c). The recorded runs on this page sent
 * user ids through nginx and checked that this function picks the same users.
 */

/** nginx's ngx_murmur_hash2 over the UTF-8 bytes of `key`. */
export function murmurHash2(key: string): number {
  const data = new TextEncoder().encode(key);
  const m = 0x5bd1e995;
  let h = data.length >>> 0;
  let i = 0;
  let len = data.length;
  while (len >= 4) {
    let k = data[i]! | (data[i + 1]! << 8) | (data[i + 2]! << 16) | (data[i + 3]! << 24);
    k = Math.imul(k, m);
    k ^= k >>> 24;
    k = Math.imul(k, m);
    h = Math.imul(h, m) ^ k;
    i += 4;
    len -= 4;
  }
  if (len === 3) h ^= data[i + 2]! << 16;
  if (len >= 2) h ^= data[i + 1]! << 8;
  if (len >= 1) {
    h ^= data[i]!;
    h = Math.imul(h, m);
  }
  h ^= h >>> 13;
  h = Math.imul(h, m);
  h ^= h >>> 15;
  return h >>> 0;
}

/** One split_clients line: a percentage (with up to two decimals) or "*" for the rest. */
export interface Part {
  readonly percent: number | "*";
  readonly value: string;
}

/**
 * The upper hash bound of each part, as nginx computes it when it reads the config: 0 marks the
 * part that takes the rest ("*", or the part that brings the total to 100%).
 */
function bounds(parts: readonly Part[]): number[] {
  let sum = 0;
  let last = 0;
  return parts.map((part) => {
    const hundredths = part.percent === "*" ? 0 : Math.round(part.percent * 100);
    sum = hundredths ? sum + hundredths : 10_000;
    if (sum > 10_000) throw new Error("percent total is greater than 100%");
    if (sum === 10_000 || hundredths === 0) return 0;
    last += Math.floor((hundredths * 0xffffffff) / 10_000);
    return last;
  });
}

/** The value split_clients gives `key`, or "" when the percentages leave it uncovered. */
export function splitClients(key: string, parts: readonly Part[]): string {
  const limits = bounds(parts);
  const hash = murmurHash2(key);
  const index = limits.findIndex((limit) => hash < limit || limit === 0);
  return index < 0 ? "" : parts[index]!.value;
}

/** The canary's version for `userId` under nginx.conf's split with `percent` to the canary. */
export function variantOf(userId: string, percent: number): "canary" | "stable" {
  if (percent <= 0) return "stable";
  return splitClients(userId, [
    { percent, value: "canary" },
    { percent: "*", value: "stable" },
  ]) as "canary" | "stable";
}

const CANARY_LINE = /^(\s*)[\d.]+% canary;\n/m;

/**
 * nginx.conf with `percent` of users on the canary. 0 deletes the line (the rollback), because
 * split_clients rejects "0%".
 */
export function withCanaryShare(conf: string, percent: number): string {
  if (!CANARY_LINE.test(conf)) throw new Error("no canary line in split_clients");
  if (percent <= 0) return conf.replace(CANARY_LINE, "");
  if (percent >= 100) return conf.replace(CANARY_LINE, "").replace("* stable;", "* canary;");
  return conf.replace(CANARY_LINE, `$1${percent}% canary;\n`);
}
