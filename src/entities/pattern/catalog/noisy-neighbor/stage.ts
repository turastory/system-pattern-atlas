import {
  NoisyNeighborSimulation,
  TENANTS,
  TICK_MS,
  type SimulationParams,
  type Tenant,
} from "@/entities/pattern/catalog/noisy-neighbor/simulation";

/** What one tenant has seen so far: its slowest reply and its 429s, and 429s in the last 0.5 s. */
export interface TenantView {
  readonly tenant: Tenant;
  readonly maxLatencyMs: number;
  readonly rejected: number;
  readonly rejectedNow: boolean;
}

export function tenantViews(sim: NoisyNeighborSimulation): TenantView[] {
  const all = sim.totals();
  const recent = sim.totals(sim.now - 500, sim.now + 1);
  return TENANTS.map((tenant) => ({
    tenant,
    maxLatencyMs: all[tenant].maxLatencyMs,
    rejected: all[tenant].rejected,
    rejectedNow: recent[tenant].rejected > 0,
  }));
}

/** The first letter after "tenant-", for seat tags. */
export function tenantTag(tenant: Tenant): string {
  return tenant.slice("tenant-".length);
}

/**
 * The thumbnail replays its runs from 0 whenever the loop time goes back and advances them
 * otherwise, so a frame costs only the ticks since the last one. Each run turns tenant-a
 * noisy at `triggerAtMs`.
 */
export class Replay {
  private sims: NoisyNeighborSimulation[];

  constructor(
    private readonly runs: readonly SimulationParams[],
    private readonly triggerAtMs: number,
  ) {
    this.sims = runs.map((params) => new NoisyNeighborSimulation(params));
  }

  at(timeMs: number): readonly NoisyNeighborSimulation[] {
    const target = Math.floor(timeMs / TICK_MS) * TICK_MS;
    if (this.sims.some((sim) => sim.now > target)) {
      this.sims = this.runs.map((params) => new NoisyNeighborSimulation(params));
    }
    for (const sim of this.sims) {
      if (sim.now < this.triggerAtMs && target >= this.triggerAtMs) {
        sim.advance(this.triggerAtMs - sim.now);
      }
      if (sim.now >= this.triggerAtMs) sim.fire();
      if (sim.now < target) sim.advance(target - sim.now);
    }
    return this.sims;
  }
}
