import { CellMap, moduloCell, movedKeys } from "@/snippets/cell-based-architecture/cellRouter";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded poison request against three cells.
 * - Start: twelve tenants send requests through the cell router; each tenant's cell answers.
 * - Event: tenant t07 sends a request that crashes the host that serves it, again and again.
 * - Notice: only cell-2's two hosts go down; the tenants of cell-1 and cell-3 keep succeeding.
 */

/**
 * The poison and deploy scenes replay recorded runs (research/verify/cell-based-architecture,
 * copied to evidence/verify/cell-based-architecture/results.tsv): Envoy 1.36.4 as the cell router
 * in front of six Go backends, two per cell, each restarted 3 s after a crash; twelve tenants send
 * 5 requests a second each. All of it runs in one container on one machine, so a "cell" here is a
 * pair of processes, not separate infrastructure. Times are ms after the fault.
 * The router scene runs the entry's cellRouter.ts on twelve tenants and then adds a fourth cell.
 */

export const HOSTS = ["1a", "1b", "2a", "2b", "3a", "3b"] as const;
export const CELLS = ["cell-1", "cell-2", "cell-3"] as const;
export const TENANTS = Array.from({ length: 12 }, (_, i) => i + 1);
export const POISON_TENANT = 7;
/** The cell of a tenant in the published envoy.yaml: t01 to t04 in cell-1, and so on. */
export const cellOfTenant = (tenant: number) => Math.floor((tenant - 1) / 4);
export const cellOfHost = (host: number) => Math.floor(host / 2);
export const tenantName = (tenant: number) => `t${String(tenant).padStart(2, "0")}`;

/** [sent at ms, tenant number, host index or -1 when Envoy answered itself, HTTP status or 0]. */
export type RecordedRequest = readonly [number, number, number, number];
/** [at ms, host index]. */
export type HostEvent = readonly [number, number];
/** [at ms, host index, 1 bad version or 0 good]. */
export type VersionEvent = readonly [number, number, number];
/** [at ms, cells of the wave joined by "+", step, 5xx the wave saw]. */
export type DeployEvent = readonly [number, string, string, number];

export type CaseId = "shared-poison" | "cell-poison" | "deploy-all" | "deploy-wave";

export interface RecordedCase {
  readonly case: string;
  /** shared (one cluster of all six hosts) or cells (the published three cells). */
  readonly topology: string;
  readonly fault: string;
  readonly requests: readonly RecordedRequest[];
  /** [sent at ms, status Envoy answered after its retries]. */
  readonly poison: readonly (readonly [number, number])[];
  readonly crashes: readonly HostEvent[];
  readonly starts: readonly HostEvent[];
  readonly versions: readonly VersionEvent[];
  readonly deploys: readonly DeployEvent[];
}

export interface RecordedData {
  readonly date: string;
  readonly image: string;
  readonly envoy: string;
  readonly go: string;
  readonly cases: readonly RecordedCase[];
}

export function caseOf(data: RecordedData, id: CaseId): RecordedCase {
  const found = data.cases.find((item) => item.case === id);
  if (!found) throw new Error(`no recorded case ${id}`);
  return found;
}

/** The scenes show this much (ms) after the fault; the load stops about then. */
export const COUNT_UNTIL = 8_000;

export const isOk = (request: RecordedRequest) => request[3] === 200;
export const after = (rc: RecordedCase, untilMs = Infinity) =>
  rc.requests.filter((request) => request[0] >= 0 && request[0] <= untilMs);
export const failedAfter = (rc: RecordedCase, untilMs = Infinity) =>
  after(rc, untilMs).filter((request) => !isOk(request));

/** Tenants with at least one failed request after the fault, up to `untilMs`. */
export const affectedTenants = (rc: RecordedCase, untilMs = Infinity) =>
  [...new Set(failedAfter(rc, untilMs).map((request) => request[1]))].sort((x, y) => x - y);

/** Whether `host` was down (crashed and not yet restarted) at `atMs`. */
export function downAt(rc: RecordedCase, host: number, atMs: number): boolean {
  const crash = rc.crashes.filter((event) => event[1] === host && event[0] <= atMs).at(-1);
  if (!crash) return false;
  return !rc.starts.some((event) => event[1] === host && event[0] > crash[0] && event[0] <= atMs);
}

/** Whether `host` ran the bad version at `atMs`. */
export function badAt(rc: RecordedCase, host: number, atMs: number): boolean {
  let bad = false;
  for (const [at, h, version] of rc.versions) if (h === host && at <= atMs) bad = version === 1;
  return bad;
}

/** The deploy step the run reached by `atMs`: push, rollback or halt of a wave. */
export const deployStepAt = (rc: RecordedCase, atMs: number) =>
  rc.deploys.filter((event) => event[0] <= atMs).at(-1);

/* ---------- The router chapter: the entry's cellRouter.ts ---------- */

const keys = (count: number) => Array.from({ length: count }, (_, i) => tenantName(i + 1));
export const ROUTER_TENANTS_BEFORE = keys(12);
export const ROUTER_TENANTS_AFTER = keys(16);

/** Where every tenant sits before and after a fourth cell joins, by both mappings. */
export function routerRun() {
  const table = new CellMap(
    CELLS,
    Object.fromEntries(
      ROUTER_TENANTS_BEFORE.map((key, i) => [key, CELLS[cellOfTenant(i + 1)] ?? "cell-1"]),
    ),
  );
  const tableBefore = Object.fromEntries(
    ROUTER_TENANTS_BEFORE.map((key) => [key, CELLS.indexOf(table.cellOf(key) as never)]),
  );
  table.addCell("cell-4");
  const tableAfter = Object.fromEntries(
    ROUTER_TENANTS_AFTER.map((key) => {
      const cell = table.place(key);
      return [key, cell === "cell-4" ? 3 : CELLS.indexOf(cell as never)];
    }),
  );
  const moduloBefore = Object.fromEntries(
    ROUTER_TENANTS_BEFORE.map((key) => [key, moduloCell(key, 3)]),
  );
  const moduloAfter = Object.fromEntries(
    ROUTER_TENANTS_AFTER.map((key) => [key, moduloCell(key, 4)]),
  );
  return {
    modulo: {
      before: moduloBefore,
      after: moduloAfter,
      moved: movedKeys(
        ROUTER_TENANTS_BEFORE,
        (key) => moduloBefore[key],
        (key) => moduloAfter[key],
      ),
    },
    table: {
      before: tableBefore,
      after: tableAfter,
      moved: movedKeys(
        ROUTER_TENANTS_BEFORE,
        (key) => tableBefore[key],
        (key) => tableAfter[key],
      ),
    },
  };
}

/* ---------- Scenes ---------- */

export type SceneId = "shared" | "cells" | "router" | "deploy";
export const SCENE_IDS: readonly SceneId[] = ["shared", "cells", "router", "deploy"];

export type Outcome = "all-affected" | "contained" | "keys-stay" | "one-cell";

/** How each scene ends, as its chapter tells it, checked against the runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  switch (scene) {
    case "shared":
      return affectedTenants(caseOf(data, "shared-poison")).length === TENANTS.length
        ? "all-affected"
        : "unexpected";
    case "cells": {
      const affected = affectedTenants(caseOf(data, "cell-poison"));
      return affected.length > 0 &&
        affected.every((tenant) => cellOfTenant(tenant) === cellOfTenant(POISON_TENANT))
        ? "contained"
        : "unexpected";
    }
    case "router": {
      const run = routerRun();
      return run.table.moved.length === 0 && run.modulo.moved.length > 0
        ? "keys-stay"
        : "unexpected";
    }
    case "deploy": {
      const all = affectedTenants(caseOf(data, "deploy-all"));
      const wave = affectedTenants(caseOf(data, "deploy-wave"));
      return all.length === TENANTS.length && wave.every((tenant) => cellOfTenant(tenant) === 0)
        ? "one-cell"
        : "unexpected";
    }
  }
}

/** The card loops the recorded poison request against three cells at this pace. */
export const THUMBNAIL_SCENARIO = {
  case: "cell-poison",
  from: -1_000,
  to: 4_000,
  slow: 1.1,
  hold: 1_400,
} as const satisfies { case: CaseId; from: number; to: number; slow: number; hold: number };
