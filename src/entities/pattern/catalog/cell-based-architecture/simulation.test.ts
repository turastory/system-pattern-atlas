import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/cell-based-architecture/recordedRuns";
import {
  affectedTenants,
  after,
  badAt,
  caseOf,
  cellOfHost,
  cellOfTenant,
  downAt,
  HOSTS,
  outcomeOf,
  POISON_TENANT,
  routerRun,
  SCENE_IDS,
} from "@/entities/pattern/catalog/cell-based-architecture/simulation";

describe("cell-based architecture recorded runs", () => {
  it("sends 5 requests a second for each of twelve tenants", () => {
    for (const id of ["shared-poison", "cell-poison", "deploy-all", "deploy-wave"] as const) {
      const sent = after(caseOf(RECORDED, id));
      expect(sent.length).toBeGreaterThanOrEqual(479);
      expect(new Set(sent.map((request) => request[1])).size).toBe(12);
    }
  });

  it("lets the poison request kill hosts in every cell of a shared fleet", () => {
    const rc = caseOf(RECORDED, "shared-poison");
    expect(new Set(rc.crashes.map((crash) => cellOfHost(crash[1]))).size).toBe(3);
    expect(affectedTenants(rc)).toHaveLength(12);
  });

  it("keeps the poison request and its retries inside one cell", () => {
    const rc = caseOf(RECORDED, "cell-poison");
    for (const crash of rc.crashes) expect(cellOfHost(crash[1])).toBe(cellOfTenant(POISON_TENANT));
    expect(affectedTenants(rc)).toEqual([5, 6, 7, 8]);
  });

  it("restarts a crashed host after about 3 s", () => {
    const rc = caseOf(RECORDED, "cell-poison");
    const [at, host] = rc.crashes[0] ?? [0, 0];
    const back = rc.starts.find((start) => start[1] === host && start[0] > at)?.[0] ?? Infinity;
    expect(back - at).toBeGreaterThanOrEqual(2_900);
    expect(back - at).toBeLessThan(3_300);
    expect(downAt(rc, host, at + 1_000)).toBe(true);
    expect(downAt(rc, host, back)).toBe(false);
    expect(HOSTS[host]?.startsWith("2")).toBe(true);
  });

  it("rolls back after one bake and halts the wave at cell-1", () => {
    const all = caseOf(RECORDED, "deploy-all");
    const wave = caseOf(RECORDED, "deploy-wave");
    expect(all.deploys.map((d) => d[2])).toEqual(["push", "rollback", "halt"]);
    expect(wave.deploys.map((d) => [d[1], d[2]])).toEqual([
      ["cell-1", "push"],
      ["cell-1", "rollback"],
      ["cell-1", "halt"],
    ]);
    expect(HOSTS.every((_, host) => badAt(all, host, 1_000))).toBe(true);
    expect(HOSTS.map((_, host) => badAt(wave, host, 1_000))).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(affectedTenants(wave).every((tenant) => cellOfTenant(tenant) === 0)).toBe(true);
  });

  it("moves most tenants by modulo mapping and none by the table when a cell joins", () => {
    const run = routerRun();
    expect(run.modulo.moved.length).toBeGreaterThan(6);
    expect(run.table.moved).toEqual([]);
    expect(["t13", "t14", "t15", "t16"].map((key) => run.table.after[key])).toEqual([3, 3, 3, 3]);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "all-affected",
      "contained",
      "keys-stay",
      "one-cell",
    ]);
  });
});
