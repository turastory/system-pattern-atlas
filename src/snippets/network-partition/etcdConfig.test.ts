import { describe, expect, it } from "vitest";

import config from "@/snippets/network-partition/etcd.conf.yml?raw";
import { quorum } from "@/snippets/network-partition/partition";

/**
 * Keys of an etcd v3.6 config file, from etcd.conf.yml.sample and the `pre-vote` JSON tag of
 * server/embed/config.go at v3.6.6 (read 2026-12-05):
 * https://github.com/etcd-io/etcd/blob/v3.6.6/etcd.conf.yml.sample
 * https://github.com/etcd-io/etcd/blob/v3.6.6/server/embed/config.go
 * etcd v3.6.6 also started with this file and logged the same values
 * (research/verify/network-partition/verify-config.sh).
 */
const DOCUMENTED: Record<string, (value: string) => boolean> = {
  name: (value) => value.length > 0,
  "data-dir": (value) => value.startsWith("/"),
  "listen-peer-urls": (value) => value.startsWith("http"),
  "listen-client-urls": (value) => value.startsWith("http"),
  "initial-advertise-peer-urls": (value) => value.startsWith("http"),
  "advertise-client-urls": (value) => value.startsWith("http"),
  "initial-cluster": (value) => value.split(",").every((item) => /^\w+=http/.test(item)),
  "initial-cluster-token": (value) => value.length > 0,
  "initial-cluster-state": (value) => ["new", "existing"].includes(value),
  "heartbeat-interval": (value) => Number.isInteger(Number(value)),
  "election-timeout": (value) => Number.isInteger(Number(value)),
  "pre-vote": (value) => ["true", "false"].includes(value),
};

function entries(text: string): Map<string, string> {
  return new Map(
    text
      .split("\n")
      .map((line) => /^([a-z-]+):\s*(\S+)\s*$/.exec(line))
      .filter((match) => match !== null)
      .map((match) => [match[1] ?? "", match[2] ?? ""]),
  );
}

describe("network-partition etcd.conf.yml", () => {
  const found = entries(config);

  it("uses only documented keys with valid values", () => {
    expect(found.size).toBe(Object.keys(DOCUMENTED).length);
    for (const [key, value] of found) {
      expect(DOCUMENTED[key], key).toBeDefined();
      expect(DOCUMENTED[key]?.(value), `${key}: ${value}`).toBe(true);
    }
  });

  it("keeps the election timeout at 10 heartbeats and Pre-Vote on in a 3-member cluster", () => {
    expect(Number(found.get("election-timeout"))).toBe(
      10 * Number(found.get("heartbeat-interval")),
    );
    expect(found.get("pre-vote")).toBe("true");
    const members = found.get("initial-cluster")?.split(",").length ?? 0;
    expect(members).toBe(3);
    expect(quorum(members)).toBe(2);
  });
});
