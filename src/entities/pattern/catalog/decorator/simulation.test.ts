import { describe, expect, it } from "vitest";

import {
  attemptsOf,
  comboTypes,
  nsPerLayer,
} from "@/entities/pattern/catalog/decorator/simulation";

describe("decorator scenes", () => {
  it("names the combination types the way the lab's generator does", () => {
    expect(comboTypes(["log", "retry", "auth"])).toEqual([
      "Log",
      "Retry",
      "LogRetry",
      "Auth",
      "LogAuth",
      "RetryAuth",
      "LogRetryAuth",
    ]);
    expect(comboTypes(["log", "metrics", "retry", "auth"])).toHaveLength(15);
  });

  it("splits the retry-outside call into three attempts", () => {
    expect(attemptsOf("timeoutOutside")).toEqual([{ start: 0, end: 101, result: "deadline" }]);
    expect(attemptsOf("retryOutside").map((attempt) => attempt.result)).toEqual([
      "timeout",
      "timeout",
      "ok",
    ]);
  });

  it("reads the cost per layer from the benchmark medians", () => {
    expect(nsPerLayer()).toBe(0.67);
  });
});
