import { describe, expect, it } from "vitest";

import config from "@/snippets/raft/etcd-learner.conf.yml?raw";

/**
 * Keys of an etcd v3.6 config file, from etcd.conf.yml.sample at v3.6.6 (read 2026-12-05):
 * https://github.com/etcd-io/etcd/blob/v3.6.6/etcd.conf.yml.sample
 * The recorded learner run started e4 with this file (research/verify/raft/run.mjs).
 */
const DOCUMENTED: Record<string, (value: string) => boolean> = {
  name: (value) => value.length > 0,
  "data-dir": (value) => value.startsWith("/"),
  "listen-peer-urls": (value) => value.startsWith("http"),
  "listen-client-urls": (value) => value.startsWith("http"),
  "initial-advertise-peer-urls": (value) => value.startsWith("http"),
  "advertise-client-urls": (value) => value.startsWith("http"),
  "initial-cluster": (value) => value.split(",").every((item) => /^\w+=http/.test(item)),
  "initial-cluster-state": (value) => ["new", "existing"].includes(value),
  "heartbeat-interval": (value) => Number.isInteger(Number(value)),
  "election-timeout": (value) => Number.isInteger(Number(value)),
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

describe("raft etcd-learner.conf.yml", () => {
  const found = entries(config);

  it("uses only documented keys with valid values", () => {
    expect(found.size).toBe(Object.keys(DOCUMENTED).length);
    for (const [key, value] of found) {
      expect(DOCUMENTED[key], key).toBeDefined();
      expect(DOCUMENTED[key]?.(value), `${key}: ${value}`).toBe(true);
    }
  });

  it("joins an existing cluster as its fourth member with the cluster's timeouts", () => {
    expect(found.get("initial-cluster-state")).toBe("existing");
    const members = found.get("initial-cluster")?.split(",") ?? [];
    expect(members).toHaveLength(4);
    expect(members.at(-1)).toBe(`${found.get("name")}=${found.get("initial-advertise-peer-urls")}`);
    expect([found.get("heartbeat-interval"), found.get("election-timeout")]).toEqual([
      "100",
      "1000",
    ]);
  });

  it("names the add, start and promote steps the recorded run took", () => {
    expect(config).toContain("member add e4 --learner");
    expect(config).toContain("--config-file etcd-learner.conf.yml");
    expect(config).toContain("member promote");
  });
});
