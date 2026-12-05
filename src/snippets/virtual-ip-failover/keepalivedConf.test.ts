import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/virtual-ip-failover/keepalived.conf?raw";

/*
 * research/verify/virtual-ip-failover/run.sh checks this file with keepalived 2.3.3 (`keepalived
 * -t`) and builds both nodes' configs of every recorded case from it. This test keeps the values
 * in line with what the page says. Keywords: keepalived.conf(5) for v2.3.3,
 * https://github.com/acassen/keepalived/blob/v2.3.3/doc/man/man5/keepalived.conf.5.in
 * (read 2026-12-06).
 */
const value = (key: string) =>
  config
    .split("\n")
    .map((line) => line.replace(/#.*/, "").trim())
    .find((line) => line.startsWith(`${key} `))
    ?.slice(key.length + 1)
    .trim();

describe("keepalived.conf", () => {
  it("runs VRRPv3 with a 1 s advertisement and priority 150 on lb1", () => {
    expect(value("vrrp_version")).toBe("3");
    expect(value("advert_int")).toBe("1");
    expect(value("priority")).toBe("150");
    expect(value("state")).toBe("BACKUP");
    expect(value("virtual_router_id")).toBe("51");
  });

  it("tracks the web server with fall 2 and the default weight", () => {
    expect(value("fall")).toBe("2");
    expect(value("rise")).toBe("2");
    expect(value("interval")).toBe("1");
    expect(value("weight")).toBeUndefined();
    expect(config).toMatch(/track_script \{\s+chk_http\s+\}/);
  });

  it("was accepted by keepalived -t", () => {
    const text = readFileSync(
      resolve(process.cwd(), "evidence/verify/virtual-ip-failover/validate.txt"),
      "utf8",
    );
    expect(text).toContain("keepalived v2.3.3 -t -f keepalived.conf: exit 0");
  });
});
