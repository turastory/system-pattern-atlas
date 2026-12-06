import { describe, expect, it } from "vitest";

import {
  candidatesByTime,
  compareToTruth,
  joinByRequestId,
  missingKey,
  parseJsonLines,
  usersMatching,
} from "@/snippets/structured-logging/logs";

const text = [
  '{"time":"2026-12-06T10:08:59.000Z","route":"/checkout","user_id":"u1","status":503}',
  '{"time":"2026-12-06T10:09:10.000Z","route":"/checkout","user_id":"u2","status":503}',
  '{"time":"2026-12-06T10:09:11.000Z","route":"/search","q":"GET /checkout from u9 returned 500\\n","user_id":"u3","status":200}',
  '{"time":"2026-12-06T10:09:12.000Z","route":"/checkout","user_id":"u4","status":200}',
  '{"time":"2026-12-06T10:09:13.000Z","path":"/checkout","userId":"u5","code":504}',
  "2026-12-06T10:09:14.000Z GET /checkout from u6 returned 503 in 9ms",
].join("\n");

describe("structured-logging logs", () => {
  const { lines, invalid } = parseJsonLines(text);
  const q = { route: "/checkout", minStatus: 500, since: "2026-12-06T10:09:00Z" };

  it("parses JSON lines and counts the rest", () => {
    expect(lines).toHaveLength(5);
    expect(invalid).toBe(1);
  });

  it("filters by field, so text inside a field never matches", () => {
    expect(usersMatching(lines, q)).toEqual(["u2"]);
  });

  it("misses a code path that names its keys differently", () => {
    expect(
      usersMatching(lines, { ...q, keys: { user: "userId", route: "path", status: "code" } }),
    ).toEqual(["u5"]);
    expect(missingKey(lines, "user_id")).toBe(1);
  });

  it("compares a result with the truth", () => {
    expect(compareToTruth(["u2", "u9"], ["u2", "u5"])).toEqual({
      found: 2,
      misses: ["u5"],
      falseMatches: ["u9"],
    });
  });

  it("joins by request_id and counts time-overlap candidates without it", () => {
    const front = [
      { time: "2026-12-06T10:00:00.050Z", duration_ms: 40, request_id: "a" },
      { time: "2026-12-06T10:00:00.200Z", duration_ms: 10, request_id: "b" },
    ];
    const back = [
      { time: "2026-12-06T10:00:00.040Z", duration_ms: 20, request_id: "a" },
      { time: "2026-12-06T10:00:00.045Z", duration_ms: 30, request_id: "c" },
      { time: "2026-12-06T10:00:00.199Z", duration_ms: 5, request_id: "b" },
    ];
    expect(joinByRequestId(front, back).map((row) => row.back.length)).toEqual([1, 1]);
    expect(candidatesByTime(front, back)).toEqual([2, 1]);
  });
});
