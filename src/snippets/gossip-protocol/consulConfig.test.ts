import { describe, expect, it } from "vitest";

import config from "@/snippets/gossip-protocol/consul.hcl?raw";
import { retransmitLimit, suspicionTimeoutMs } from "@/snippets/gossip-protocol/swim";

/*
 * gossip_lan keys and defaults from Consul's agent configuration reference (read 2026-12-06):
 * https://developer.hashicorp.com/consul/docs/reference/agent/configuration-file/gossip
 * Consul 1.22.7 `consul validate` accepts this file and rejects an unknown gossip_lan key
 * (research/verify/gossip-protocol/verify-config.sh, logged to verify-config.log).
 */
const DEFAULTS: Record<string, string> = {
  gossip_nodes: "3",
  gossip_interval: '"200ms"',
  probe_interval: '"1s"',
  probe_timeout: '"500ms"',
  retransmit_mult: "4",
  suspicion_mult: "4",
};

/** `key = value` lines inside the gossip_lan block, comments dropped. */
function gossipLan(text: string): Map<string, string> {
  const lines = text
    .split("\n")
    .map((line) => line.replace(/#.*/, "").trim())
    .filter(Boolean);
  const open = lines.indexOf("gossip_lan {");
  const close = lines.indexOf("}", open);
  return new Map(
    lines
      .slice(open + 1, close)
      .map((line) => line.split("=").map((part) => part.trim()) as [string, string]),
  );
}

describe("consul.hcl", () => {
  const values = gossipLan(config);

  it("sets only documented gossip_lan keys, at Consul's defaults", () => {
    expect(values.size).toBe(Object.keys(DEFAULTS).length);
    for (const [key, value] of values) expect(DEFAULTS[key], key).toBe(value);
  });

  it("gives the retransmit count and suspicion timeout memberlist computes from them", () => {
    expect(retransmitLimit(Number(values.get("retransmit_mult")), 128)).toBe(12);
    expect(suspicionTimeoutMs(Number(values.get("suspicion_mult")), 8, 1_000)).toBe(4_000);
  });
});
