import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/lamport-clock/mongod.conf?raw";

/**
 * Options from the MongoDB Manual (read 2026-12-04):
 * - Configuration file options: replication.replSetName, net.bindIpAll, setParameter.
 *   https://www.mongodb.com/docs/manual/reference/configuration-options/
 * - maxAcceptableLogicalClockDriftSecs: integer, default 31536000 (1 year), startup only.
 *   https://www.mongodb.com/docs/manual/reference/parameters/#mongodb-parameter-param.maxAcceptableLogicalClockDriftSecs
 *   The r8.0.38 source defines it as how far a new $clusterTime may be ahead of the node's wall
 *   clock: https://github.com/mongodb/mongo/blob/r8.0.38/src/mongo/db/vector_clock_document.idl#L56-L67
 * The file itself started mongo:8.0 in research/verify/lamport-clock/run.sh, and getParameter
 * then reported 86400 (step 0).
 */
const SECTIONS: Record<string, readonly string[]> = {
  replication: ["replSetName", "oplogSizeMB"],
  net: ["bindIp", "bindIpAll", "port"],
  setParameter: ["maxAcceptableLogicalClockDriftSecs"],
};

describe("mongod.conf", () => {
  const file = parse(config) as Record<string, Record<string, unknown>>;

  it("uses only documented sections and options", () => {
    for (const [section, options] of Object.entries(file)) {
      expect(Object.keys(SECTIONS), section).toContain(section);
      for (const option of Object.keys(options))
        expect(SECTIONS[section], option).toContain(option);
    }
  });

  it("runs as a replica set member, which keeps a cluster time", () => {
    expect(file.replication?.replSetName).toBe("rs0");
  });

  it("bounds how far a received cluster time may run ahead of the wall clock, below the one-year default", () => {
    const drift = file.setParameter?.maxAcceptableLogicalClockDriftSecs;
    expect(Number.isInteger(drift)).toBe(true);
    expect(drift).toBeGreaterThan(0);
    expect(drift).toBeLessThan(31_536_000);
  });
});
