import { describe, expect, it } from "vitest";

import config from "@/snippets/heartbeat/akka-cluster.conf?raw";

/*
 * Keys and defaults of akka.cluster.failure-detector in akka-cluster's reference.conf (read
 * 2026-12-06): https://github.com/akka/akka-core/blob/main/akka-cluster/src/main/resources/reference.conf
 * Advice on threshold 12 and acceptable-heartbeat-pause 7s for cloud networks:
 * https://doc.akka.io/libraries/akka-core/current/typed/failure-detector.html
 * No Akka runtime checks this file; the test keeps it to the documented keys and value kinds.
 */
const DOCUMENTED: Record<string, "duration" | "number" | "class"> = {
  "implementation-class": "class",
  "heartbeat-interval": "duration",
  threshold: "number",
  "max-sample-size": "number",
  "min-std-deviation": "duration",
  "acceptable-heartbeat-pause": "duration",
  "monitored-by-nr-of-members": "number",
  "expected-response-after": "duration",
};

/** The `key = value` lines of the one block in the file, comments dropped. */
function block(text: string): { path: string; values: Map<string, string> } {
  const lines = text
    .split("\n")
    .map((line) => line.replace(/#.*/, "").trim())
    .filter(Boolean);
  const open = lines.findIndex((line) => line.endsWith("{"));
  const path = (lines[open] ?? "").replace("{", "").trim();
  const values = new Map(
    lines
      .slice(open + 1, lines.indexOf("}"))
      .map((line) => line.split("=").map((part) => part.trim()) as [string, string]),
  );
  return { path, values };
}

const ms = (value: string): number => {
  const match = /^(\d+(?:\.\d+)?)\s*(ms|s)$/.exec(value);
  if (!match) throw new Error(`not a duration: ${value}`);
  return Number(match[1]) * (match[2] === "s" ? 1000 : 1);
};

describe("akka-cluster.conf", () => {
  const { path, values } = block(config);

  it("sets only documented failure detector keys, with values of the right kind", () => {
    expect(path).toBe("akka.cluster.failure-detector");
    expect(values.size).toBeGreaterThan(0);
    for (const [key, value] of values) {
      const kind = DOCUMENTED[key];
      expect(kind, key).toBeDefined();
      if (kind === "duration") expect(ms(value)).toBeGreaterThan(0);
      if (kind === "number") expect(Number.isFinite(Number(value))).toBe(true);
      if (kind === "class") expect(value).toBe('"akka.remote.PhiAccrualFailureDetector"');
    }
  });

  it("raises the threshold and the accepted pause above the defaults (8.0 and 3 s)", () => {
    expect(Number(values.get("threshold"))).toBe(12);
    expect(ms(values.get("acceptable-heartbeat-pause") ?? "")).toBe(7_000);
    expect(ms(values.get("heartbeat-interval") ?? "")).toBeLessThan(
      ms(values.get("acceptable-heartbeat-pause") ?? ""),
    );
  });
});
