import { describe, expect, it } from "vitest";

import dotenvFile from "@/snippets/improper-instantiation/database-url.env?raw";

/**
 * Pool settings pgxpool.ParseConfig reads from a connection string, from its doc comment in
 * pgx v5.13.0: https://github.com/jackc/pgx/blob/v5.13.0/pgxpool/pool.go
 * research/verify/improper-instantiation/run.sh also parses this URL with pgxpool itself.
 */
const INTEGER_KEYS = new Map([
  ["pool_max_conns", 1],
  ["pool_min_conns", 0],
  ["pool_min_idle_conns", 0],
]);
const DURATION_KEYS = new Set([
  "pool_max_conn_lifetime",
  "pool_max_conn_idle_time",
  "pool_health_check_period",
  "pool_max_conn_lifetime_jitter",
  "pool_ping_timeout",
]);
/** A Go duration with units, such as 30m or 1h30m. */
const DURATION = /^(\d+(\.\d+)?(ns|us|µs|ms|s|m|h))+$/;

function poolSettings(text: string): URLSearchParams {
  const line = text.split("\n").find((l) => l.startsWith("DATABASE_URL="));
  if (!line) throw new Error("no DATABASE_URL");
  return new URL(line.slice("DATABASE_URL=".length)).searchParams;
}

/** Problems with the pool_* settings; empty when they are valid. */
function problems(params: URLSearchParams): string[] {
  const found: string[] = [];
  for (const [key, value] of params) {
    if (!key.startsWith("pool_")) continue;
    const min = INTEGER_KEYS.get(key);
    if (min !== undefined) {
      if (!/^\d+$/.test(value) || Number(value) < min) found.push(`${key}=${value}`);
    } else if (DURATION_KEYS.has(key)) {
      if (!DURATION.test(value)) found.push(`${key}=${value}`);
    } else found.push(`unknown ${key}`);
  }
  return found;
}

describe("database-url.env", () => {
  it("sets a bounded pool with lifetimes", () => {
    const params = poolSettings(dotenvFile);
    expect(params.get("pool_max_conns")).toBe("10");
    expect(params.get("pool_max_conn_idle_time")).toBe("5m");
    expect(problems(params)).toEqual([]);
  });

  it("flags broken copies", () => {
    const broken = (from: string, to: string) =>
      problems(poolSettings(dotenvFile.replace(from, to)));
    expect(broken("pool_max_conns=10", "pool_max_conns=0")).toEqual(["pool_max_conns=0"]);
    expect(broken("pool_max_conns=10", "pool_max_conns=ten")).toEqual(["pool_max_conns=ten"]);
    expect(broken("pool_max_conn_idle_time=5m", "pool_max_conn_idle_time=5")).toEqual([
      "pool_max_conn_idle_time=5",
    ]);
    // pgx itself accepts this and sends it to the server as a runtime parameter.
    expect(broken("pool_max_conns=10", "pool_max_con=10")).toEqual(["unknown pool_max_con"]);
  });
});
