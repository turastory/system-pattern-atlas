/**
 * Logs, metrics and traces of one incident as recorded runs (research/verify/three-pillars,
 * copied to recordedRuns.ts). Local runs on one machine: every container shares a colima VM
 * (4 vCPUs) on a 14-core host. A shop service calls an inventory service with a 400 ms timeout;
 * 20 requests per second for 90 s; from 30 s to 60 s inventory's database wait for warehouse w3
 * grows from 5 to 20 ms to 150 to 600 ms. Both services expose a Prometheus histogram and counter
 * with trace_id exemplars (prom/prometheus v3.8.0, scrape every 5 s), write slog JSON lines with
 * trace_id (snippets/three-pillars LogHandler) and OpenTelemetry spans (stdouttrace, every trace
 * kept).
 *
 * Thumbnail scenario (stage.ts THUMB_P99, from tp/metrics):
 * - The shop's p99 line runs low, jumps during the incident band and falls back.
 * - Red log ticks appear under the band; a four-span trace grows below.
 * - A link line drops from the exemplar on the p99 line through the log and the trace.
 */
import { RECORDED } from "@/entities/pattern/catalog/three-pillars/recordedRuns";

export type SceneId = "metrics" | "logs" | "traces" | "link" | "wide";

function rowsOf(run: string, node?: string) {
  return RECORDED.rows.filter(
    (row) => row.run === run && (node === undefined || row.node === node),
  );
}

/** The value of `metric` in `run` (on `node` when given). */
export function recorded(run: string, metric: string, node?: string): string {
  const found = rowsOf(run, node).find((row) => row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${node ?? ""} ${metric}`);
  return found.value;
}

const num = (run: string, metric: string, node?: string) => Number(recorded(run, metric, node));
/** "a:1,b:2" as pairs. */
const pairs = (value: string) =>
  value.split(",").map((item) => {
    const [k = "", v = ""] = item.split(":");
    return [k, v] as const;
  });
const perJob = (value: string) =>
  Object.fromEntries(pairs(value).map(([k, v]) => [k, Number(v)])) as Record<string, number>;

/** A Prometheus range query: seconds from the load start and the value. */
export type Series = readonly (readonly [number, number])[];
const series = (value: string): Series => pairs(value).map(([t, v]) => [Number(t), Number(v)]);

const [slowOn = 0, slowOff = 0] = recorded("tp/client", "slow_window_ms", "load")
  .split(",")
  .map(Number);

export const INCIDENT = { fromMs: slowOn, toMs: slowOff, loadSeconds: 90, requests: 1800 };

const at3 = (value: string) => value.split(",").map(Number) as [number, number, number];

export const METRICS = {
  shopP99: series(recorded("tp/metrics", "p99_seconds", "shop")),
  inventoryP99: series(recorded("tp/metrics", "p99_seconds", "inventory")),
  errorRatio: series(recorded("tp/metrics", "error_ratio", "shop")),
  /** At 30, 60 and 90 s, each over the 30 s before. */
  shopP99At: at3(recorded("tp/metrics", "p99_at_30_60_90", "shop")),
  inventoryP99At: at3(recorded("tp/metrics", "p99_at_30_60_90", "inventory")),
  errorRatioAt: at3(recorded("tp/metrics", "error_ratio_at_30_60_90", "shop")),
  /** "job route code" of every request counter series. */
  labelSets: recorded("tp/metrics", "label_sets", "prometheus").split(","),
  series: perJob(recorded("tp/metrics", "series", "prometheus")),
  scrapes: perJob(recorded("tp/metrics", "scrapes_100s", "prometheus")),
  exemplars: num("tp/metrics", "exemplars_shop", "prometheus"),
  exemplarsIncident: num("tp/metrics", "exemplars_incident", "prometheus"),
  exemplarsIncident5xx: num("tp/metrics", "exemplars_incident_5xx", "prometheus"),
  exemplarLine: recorded("tp/metrics", "exposition_example", "shop"),
};

const [exTrace = "", exSeconds = "0", exLe = "", exCode = ""] = recorded(
  "tp/metrics",
  "slowest_exemplar",
  "prometheus",
).split(" ");

export const EXEMPLAR = {
  traceId: exTrace,
  seconds: Number(exSeconds),
  le: exLe.replace("le=", ""),
  code: exCode.replace("code=", ""),
};

export interface WarehouseRow {
  readonly warehouse: string;
  readonly requests: number;
  readonly errors: number;
  readonly p99Ms: number;
}
const warehouses = (value: string): WarehouseRow[] =>
  value.split(",").map((item) => {
    const [warehouse = "", requests = "0", errors = "0", p99 = "0"] = item.split(":");
    return { warehouse, requests: Number(requests), errors: Number(errors), p99Ms: Number(p99) };
  });

export const LOGS = {
  shopLines: num("tp/logs", "lines", "shop"),
  inventoryLines: num("tp/logs", "lines", "inventory"),
  errorLines: num("tp/logs", "error_lines", "shop"),
  errorTexts: recorded("tp/logs", "error_texts", "shop"),
  errorWarehouses: recorded("tp/logs", "error_warehouses", "shop"),
  example: JSON.parse(recorded("tp/logs", "example_error", "shop")) as Record<string, unknown>,
  before: warehouses(recorded("tp/logs", "by_warehouse_before", "shop")),
  incident: warehouses(recorded("tp/logs", "by_warehouse_incident", "shop")),
  inventoryWarn: recorded("tp/logs", "warn_texts", "inventory"),
};

export interface TraceSpan {
  readonly service: string;
  readonly name: string;
  readonly durationMs: number;
  readonly selfMs: number;
  readonly isError: boolean;
}

export const TRACE = {
  spans: num("tp/traces", "count", "spans"),
  perTrace: num("tp/traces", "per_trace", "spans"),
  /** The slowest incident exemplar's trace, root first (whereTimeWent in snippets/three-pillars). */
  exemplar: rowsOf("tp/traces", "exemplar")
    .filter((row) => row.metric.startsWith("span_"))
    .map((row): TraceSpan => {
      // "service name with spaces durationMs selfMs status"
      const parts = row.value.split(" ");
      const status = parts.pop() ?? "";
      const selfMs = Number(parts.pop());
      const durationMs = Number(parts.pop());
      const [service = "", ...name] = parts;
      return { service, name: name.join(" "), durationMs, selfMs, isError: status === "error" };
    }),
};

export const LINK = {
  traceId: recorded("tp/link", "trace_id", "exemplar"),
  logLines: num("tp/link", "log_lines", "exemplar"),
  shopLog: JSON.parse(recorded("tp/link", "log_shop", "exemplar")) as Record<string, unknown>,
  inventoryLog: JSON.parse(recorded("tp/link", "log_inventory", "exemplar")) as Record<
    string,
    unknown
  >,
  spans: num("tp/link", "spans", "exemplar"),
};

const bytes = perJob(recorded("tp/volume", "bytes", "logs"));
const traceBytes = perJob(recorded("tp/volume", "bytes", "traces"));

export const VOLUME = {
  requests: num("tp/volume", "requests", "load"),
  metrics: {
    samples: num("tp/volume", "samples", "metrics"),
    bytes: num("tp/volume", "scraped_bytes_estimate", "metrics"),
  },
  logs: {
    lines: num("tp/volume", "lines", "logs"),
    bytes: (bytes.shop ?? 0) + (bytes.inventory ?? 0),
  },
  traces: {
    spans: num("tp/volume", "spans", "traces"),
    bytes: (traceBytes.shop ?? 0) + (traceBytes.inventory ?? 0),
  },
};

export const CLIENT = {
  p99Before: num("tp/client", "p99_ms_before", "load"),
  p99Incident: num("tp/client", "p99_ms_incident", "load"),
  p99After: num("tp/client", "p99_ms_after", "load"),
  errorsIncident: num("tp/client", "errors_incident", "load"),
};

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 5_500, holdMs: 2_500 } as const;
