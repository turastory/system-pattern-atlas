import { describe, expect, it } from "vitest";

import { ConfigHolder, rollout, type Validate } from "@/snippets/bad-config-push/configPush";

interface Config {
  readonly features: readonly string[];
  readonly timeoutMs: number;
}

const validate: Validate<Config> = (raw) => {
  const value = raw as Partial<Config> | null;
  if (!value || !Array.isArray(value.features)) return { ok: false, error: "features missing" };
  if (typeof value.timeoutMs !== "number" || value.timeoutMs < 1)
    return { ok: false, error: "timeoutMs must be a positive number" };
  return { ok: true, value: value as Config };
};

const good: Config = { features: ["a", "b"], timeoutMs: 500 };

describe("ConfigHolder", () => {
  it("applies a config that validates", () => {
    const holder = new ConfigHolder(good, validate);
    const next = { features: ["a"], timeoutMs: 300 };
    expect(holder.apply(next)).toEqual({ applied: true, version: 2 });
    expect(holder.current).toEqual(next);
  });

  it("keeps the last known good config when the new one is invalid", () => {
    const holder = new ConfigHolder(good, validate);
    expect(holder.apply({ features: ["a"], timeoutMs: "" })).toEqual({
      applied: false,
      error: "timeoutMs must be a positive number",
    });
    expect(holder.current).toBe(good);
    expect(holder.version).toBe(1);
  });
});

/** A fleet whose servers turn unhealthy once they get the bad config. */
function fleet(size: number, rejects = false) {
  const state = Array.from({ length: size }, () => ({ bad: false }));
  let clock = 0;
  const rolledBack: number[] = [];
  const options = {
    push: async (target: number) => {
      if (rejects) return false;
      state[target] = { bad: true };
      return true;
    },
    healthy: async (target: number) => !state[target]?.bad,
    rollback: async (target: number) => {
      state[target] = { bad: false };
      rolledBack.push(target);
    },
    bakeMs: 1000,
    pollMs: 100,
    sleep: async (ms: number) => {
      clock += ms;
    },
    now: () => clock,
  };
  return { state, options, rolledBack };
}

const WAVES = [[0], [1, 2, 3], [4, 5, 6, 7, 8, 9, 10, 11]];

describe("rollout", () => {
  it("stops after the first wave and rolls it back when a server turns unhealthy", async () => {
    const { state, options, rolledBack } = fleet(12);
    const result = await rollout(WAVES, options);
    expect(result.reached).toEqual([0]);
    expect(result.haltedBy).toEqual({ target: 0, reason: "unhealthy" });
    expect(rolledBack).toEqual([0]);
    expect(state.every((server) => !server.bad)).toBe(true);
  });

  it("stops on the first rejection", async () => {
    const { options } = fleet(12, true);
    const result = await rollout(WAVES, options);
    expect(result.haltedBy).toEqual({ target: 0, reason: "rejected" });
  });

  it("goes through every wave, a bake time apart, when servers stay healthy", async () => {
    const { options } = fleet(12);
    let clock = 0;
    const result = await rollout(WAVES, {
      ...options,
      push: async () => true,
      sleep: async (ms) => {
        clock += ms;
      },
      now: () => clock,
    });
    expect(result.haltedBy).toBeNull();
    expect(result.reached).toHaveLength(12);
    expect(clock).toBe(3 * 1000);
  });
});
