/**
 * Pre-provisioning for the loss of zones: how many replicas to run so that the zones left after a
 * loss already carry the whole load, with no new capacity launched during the failure.
 *
 * - perZone = ceil(need / (zones - lost)): every surviving zone must hold its share of `need`.
 * - With 3 zones and 1 lost this is 50% more than `need`, the overprovisioning Amazon describes
 *   for services spread over three Availability Zones; each zone then runs at about two thirds of
 *   what it was provisioned for.
 *
 * https://builder.aws.com/content/3K9SiqiJ369TGkkGzqPM95BuYWI/static-stability-using-availability-zones
 * The static-stability entry draws its last chapter from these functions.
 */

export interface Provision {
  readonly perZone: number;
  readonly total: number;
  /** Extra capacity over `need`, as a fraction (0.5 = 50%). */
  readonly extra: number;
  /** Share of the provisioned capacity in use with every zone up. */
  readonly utilization: number;
}

export function provisionFor(need: number, zones: number, lost = 1): Provision {
  if (need <= 0) throw new Error("need must be positive");
  if (lost < 0 || zones - lost < 1) throw new Error("at least one zone must remain");
  const perZone = Math.ceil(need / (zones - lost));
  const total = perZone * zones;
  return { perZone, total, extra: total / need - 1, utilization: need / total };
}

/** The extra capacity a zone loss needs with no rounding: lost / (zones - lost). */
export const extraForLoss = (zones: number, lost = 1): number => lost / (zones - lost);

/** Whether `replicas` per zone carry `load` after losing the zones in `lost`. */
export function carriesLoad(
  replicasPerZone: readonly number[],
  lost: readonly number[],
  capacityPerReplica: number,
  load: number,
): boolean {
  const left = replicasPerZone.reduce(
    (sum, replicas, zone) => (lost.includes(zone) ? sum : sum + replicas),
    0,
  );
  return left * capacityPerReplica >= load;
}
