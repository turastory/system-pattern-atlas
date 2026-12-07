import { describe, expect, it } from "vitest";

import {
  recommend,
  scaleUp,
  stabilizedDown,
  utilization,
} from "@/snippets/horizontal-pod-autoscaler/replicas";

const bounds = { minReplicas: 1, maxReplicas: 8 };

describe("horizontal-pod-autoscaler replicas.ts", () => {
  it("measures utilization against the CPU requests", () => {
    // One Pod using 500m of a 200m request is at 250%.
    expect(utilization([500], [200])).toBe(250);
    // Truncated to a whole percent.
    expect(utilization([101, 100], [200, 200])).toBe(50);
    expect(() => utilization([500], [0])).toThrow("missing request for cpu");
  });

  it("scales by the ratio to the target, outside the tolerance", () => {
    const reading = { currentReplicas: 1, readyPods: 1, utilization: 250, target: 50 };
    expect(recommend(reading)).toBe(5);
    expect(recommend({ ...reading, currentReplicas: 3, readyPods: 3, utilization: 54 })).toBe(3);
    expect(recommend({ ...reading, currentReplicas: 3, readyPods: 3, utilization: 56 })).toBe(4);
    expect(recommend({ ...reading, currentReplicas: 6, readyPods: 6, utilization: 5 })).toBe(1);
    // The Kubernetes walkthrough: 305% against 50% on one Pod asks for 7.
    expect(recommend({ ...reading, utilization: 305 })).toBe(7);
  });

  it("limits a scale-up to +100% or +4 Pods, then to maxReplicas", () => {
    expect(
      scaleUp({ currentReplicas: 1, readyPods: 1, utilization: 305, target: 50 }, bounds),
    ).toBe(5);
    expect(
      scaleUp({ currentReplicas: 5, readyPods: 5, utilization: 120, target: 50 }, bounds),
    ).toBe(8);
    expect(scaleUp({ currentReplicas: 2, readyPods: 2, utilization: 30, target: 50 }, bounds)).toBe(
      2,
    );
  });

  it("scales down only to the highest recommendation of the window", () => {
    const history = [
      { atSeconds: 0, replicas: 6 },
      { atSeconds: 30, replicas: 1 },
      { atSeconds: 45, replicas: 1 },
    ];
    expect(stabilizedDown(history, 50, 60)).toBe(6);
    expect(stabilizedDown(history, 61, 60)).toBe(1);
    expect(() => stabilizedDown(history, 1000, 60)).toThrow();
  });
});
