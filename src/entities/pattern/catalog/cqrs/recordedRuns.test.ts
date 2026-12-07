import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/cqrs/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const lines = readFileSync(resolve(process.cwd(), "evidence/verify/cqrs/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(lines.filter((cells) => cells.length === 2));
const row = (id: string, metric: string) =>
  lines.find((cells) => cells[0] === id && cells[1] === metric);
const num = (id: string, metric: string) => Number(row(id, metric)?.[2]);

describe("cqrs recorded runs match results.tsv", () => {
  it("records the date and server", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.server_version).toContain(RECORDED.serverVersion);
  });

  it("copies the seed and the rebuild", () => {
    expect(num("seed", "orders")).toBe(RECORDED.seed.orders);
    expect(num("seed", "order_lines")).toBe(RECORDED.seed.orderLines);
    expect(num("seed", "order_events")).toBe(RECORDED.seed.events);
    expect(num("rebuild", "events_projected")).toBe(RECORDED.rebuild.events);
    expect(row("rebuild", "events_projected")?.[3]).toContain(`${RECORDED.rebuild.calls} calls`);
    expect(num("rebuild", "seconds")).toBe(RECORDED.rebuild.seconds);
  });

  it("copies the query plans, which gave the same answers", () => {
    expect(row("same-answer", "my_orders")?.[2]).toBe("true");
    expect(row("same-answer", "top_products")?.[2]).toBe("true");
    expect(row("same-answer-after-rebuild", "my_orders")?.[2]).toBe("true");
    for (const [name, { ms, buffers }] of Object.entries(RECORDED.queries)) {
      expect(num(`query/${name}`, "execution_ms_median"), name).toBe(ms);
      expect(num(`query/${name}`, "shared_buffers"), name).toBe(buffers);
    }
  });

  it("copies the write cost and the read lag", () => {
    expect(num("write/async", "place_order_ms_p50")).toBe(RECORDED.write.asyncP50Ms);
    expect(num("write/inline", "place_order_ms_p50")).toBe(RECORDED.write.inlineP50Ms);
    expect(num("lag/read-after-write", "misses")).toBe(RECORDED.lag.misses);
    expect(num("lag/read-after-write", "visible_ms_p50")).toBe(RECORDED.lag.visibleP50Ms);
    expect(num("lag/read-after-write", "visible_ms_max")).toBe(RECORDED.lag.visibleMaxMs);
    expect(num("lag/wait-for-position", "misses")).toBe(RECORDED.waitForPosition.misses);
    expect(num("lag/wait-for-position", "wait_ms_p50")).toBe(RECORDED.waitForPosition.waitP50Ms);
    expect(num("lag/wait-for-position", "wait_ms_max")).toBe(RECORDED.waitForPosition.waitMaxMs);
  });
});
