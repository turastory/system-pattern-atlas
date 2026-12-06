// k6 load test: the same 500 requests per second offered two ways to a service that pauses
// for 1 s at 10 s and 30 s into each 40 s phase.
//   closed: 4 VUs, each sends a request, waits for the answer, then sleeps the rest of its
//           8 ms slot. While the service pauses, each VU has one request in flight and sends
//           nothing else, so the pause leaves 4 slow samples per stall.
//   open:   constant-arrival-rate starts 500 iterations per second whatever the responses do,
//           so the requests due during the pause are sent and wait.
// Run: k6 run -e TARGET=http://localhost:9100 open-vs-closed.k6.js
/* global __ENV */
import http from "k6/http";
import { sleep } from "k6";

const TARGET = __ENV.TARGET || "http://localhost:9100";
const PHASE_S = 40;
const SLOT_S = 4 / 500;

export const options = {
  summaryTrendStats: ["avg", "med", "p(90)", "p(99)", "p(99.9)", "max", "count"],
  scenarios: {
    closed: {
      executor: "constant-vus",
      vus: 4,
      duration: `${PHASE_S}s`,
      exec: "paced",
    },
    open: {
      executor: "constant-arrival-rate",
      rate: 500,
      timeUnit: "1s",
      duration: `${PHASE_S}s`,
      preAllocatedVUs: 600,
      maxVUs: 1000,
      startTime: `${PHASE_S + 5}s`,
      exec: "arrival",
    },
    pauses: {
      executor: "per-vu-iterations",
      vus: 1,
      iterations: 1,
      maxDuration: `${2 * PHASE_S + 10}s`,
      exec: "pause",
    },
  },
  // Thresholds on each scenario make k6 report its own latency line.
  thresholds: {
    "http_req_duration{scenario:closed}": ["max>=0"],
    "http_req_duration{scenario:open}": ["max>=0"],
  },
};

export function paced() {
  const started = Date.now();
  http.get(TARGET);
  sleep(Math.max(0, SLOT_S - (Date.now() - started) / 1000));
}

export function arrival() {
  http.get(TARGET);
}

// Pauses at 10 s and 30 s into each phase; the open phase starts PHASE_S + 5 s in.
export function pause() {
  const start = Date.now();
  for (const at of [10, 30, PHASE_S + 15, PHASE_S + 35]) {
    sleep(Math.max(0, at - (Date.now() - start) / 1000));
    http.get(`${TARGET}/stall?ms=1000`, { tags: { name: "stall" } });
  }
}
