import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { LINUX_SYN_DEFAULTS, synSchedule } from "@/snippets/tcp-handshake/handshake";
import config from "@/snippets/tcp-handshake/sysctl.conf?raw";

/*
 * research/verify/tcp-handshake/sysctl-check.sh gives every key of this file to a new container
 * network namespace with `docker run --sysctl` (the kernel rejects unknown keys and bad values)
 * and reads each back; evidence/verify/tcp-handshake/sysctl-check.txt is that run. Keys are
 * documented in https://docs.kernel.org/networking/ip-sysctl.html (read 2026-12-07).
 */

const settings = Object.fromEntries(
  config
    .split("\n")
    .filter((line) => /^[a-z]/.test(line))
    .map((line) => line.split("=").map((part) => part.trim()) as [string, string]),
);
const readBack = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/tcp-handshake/sysctl-check.txt"), "utf8")
    .trim()
    .split("\n")
    .filter((line) => line.startsWith("net."))
    .map((line) => line.split(" ") as [string, string]),
);

describe("tcp handshake sysctl.conf", () => {
  it("sets only documented keys, and the kernel kept every value", () => {
    expect(Object.keys(settings)).toEqual([
      "net.core.somaxconn",
      "net.ipv4.tcp_max_syn_backlog",
      "net.ipv4.tcp_syncookies",
      "net.ipv4.tcp_abort_on_overflow",
      "net.ipv4.tcp_syn_retries",
      "net.ipv4.tcp_syn_linear_timeouts",
    ]);
    expect(readBack).toEqual(settings);
  });

  it("keeps the SYN schedule the comments describe: give up after 131 s", () => {
    const config = {
      ...LINUX_SYN_DEFAULTS,
      synRetries: Number(settings["net.ipv4.tcp_syn_retries"]),
      linearTimeouts: Number(settings["net.ipv4.tcp_syn_linear_timeouts"]),
    };
    expect(synSchedule(config).giveUpAtMs).toBe(131_000);
  });
});
