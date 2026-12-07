import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CASE_IDS,
  DRIVERS,
  passedOf,
  SIZE,
  SUITES,
  SWAP,
} from "@/entities/pattern/catalog/hexagonal-architecture/recordedRuns";

// Vitest runs from site/; the recorded run is copied under evidence/.
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/hexagonal-architecture/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const get = (key: string) => results.get(key);
const NAMES = {
  placed: "places an order",
  quantity: "rejects quantity 0",
  sku: "rejects an unknown sku",
  stock: "rejects past stock",
  declined: "rejects a declined charge",
  total: "charges price times quantity",
} as const;
const CODE = { sqlite_error: "ERR_SQLITE_ERROR", conn_refused: "ECONNREFUSED" } as const;

describe("hexagonal-architecture recorded runs", () => {
  it("records the run's setup", () => {
    expect(get("node")).toBe("v24.21.0");
    expect(get("cases")).toBe(String(CASE_IDS.length));
    expect(get("repeat")).toBe("30");
  });

  it.each([
    ["directNoInfra", "direct_no_infra"],
    ["directDbOnly", "direct_db_no_payment"],
  ] as const)("%s fails the cases results.tsv lists, with the same error", (name, key) => {
    const suite = SUITES[name];
    expect(get(`${key}_passed`)).toBe(`${passedOf(suite)}/6`);
    const failures = CASE_IDS.flatMap((id) => {
      const outcome = suite.cases[id];
      return outcome === "pass" ? [] : [`${NAMES[id]}:${CODE[outcome]}`];
    });
    expect(get(`${key}_failures`)).toBe(failures.join(";"));
  });

  it.each([
    ["direct", "direct_suite"],
    ["hexUnit", "hex_unit_suite"],
    ["hexIntegration", "hex_integration_suite"],
  ] as const)("%s passes 6/6 in the recorded median time", (name, key) => {
    expect(get(`${key}_passed`)).toBe("6/6");
    expect(Number(get(`${key}_median_ms`))).toBe(SUITES[name].medianMs);
  });

  it("runs the core on in-memory adapters with nothing else", () => {
    expect(get("hex_unit_no_infra_passed")).toBe("6/6");
  });

  it("records the storage swap", () => {
    expect(Number(get("swap_direct_rules_file_lines_added"))).toBe(SWAP.direct.added);
    expect(Number(get("swap_direct_rules_file_lines_removed"))).toBe(SWAP.direct.removed);
    expect(Number(get("swap_hex_core_lines_changed"))).toBe(SWAP.hex.coreLines);
    expect(Number(get("swap_hex_main_lines_added"))).toBe(SWAP.hex.mainAdded);
    expect(Number(get("swap_hex_main_lines_removed"))).toBe(SWAP.hex.mainRemoved);
    expect(Number(get("swap_hex_new_adapter_lines"))).toBe(SWAP.hex.newAdapterLines);
    expect(get("swap_direct_suite_passed")).toBe("6/6");
    expect(get("swap_hex_integration_passed")).toBe("6/6");
    expect(get("swap_hex_unit_passed")).toBe("6/6");
  });

  it("records both driving adapters on one use case", () => {
    expect(Number(get("driver_http_status"))).toBe(DRIVERS.http.status);
    expect(JSON.parse(get("driver_http_body") ?? "")).toEqual(DRIVERS.http.body);
    expect(JSON.parse(get("driver_cli_body") ?? "")).toEqual(DRIVERS.cli.body);
    expect(JSON.parse(get("driver_cli_declined_body") ?? "")).toEqual(DRIVERS.cliDeclined.body);
    expect(Number(get("driver_http_lines"))).toBe(DRIVERS.http.lines);
    expect(Number(get("driver_cli_lines"))).toBe(DRIVERS.cli.lines);
  });

  it("records the size of both variants", () => {
    expect(Number(get("size_direct_files"))).toBe(SIZE.direct.files);
    expect(Number(get("size_direct_lines"))).toBe(SIZE.direct.lines);
    expect(Number(get("size_hex_files"))).toBe(SIZE.hex.files);
    expect(Number(get("size_hex_lines"))).toBe(SIZE.hex.lines);
    expect(Number(get("size_hex_core_lines"))).toBe(SIZE.hex.coreLines);
  });
});
