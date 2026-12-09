/**
 * The check that lets one service deploy without its neighbours: before a provider version
 * ships, compare the fields it will return with the fields every consumer already running in
 * that environment reads (consumer-driven contracts, the question Pact's can-i-deploy answers).
 * A rename then goes in three releases (expand, move readers, contract) instead of one release
 * of every service at once.
 */

export interface ProviderVersion {
  readonly service: string;
  readonly version: string;
  /** Fields of the response this version returns. */
  readonly fields: readonly string[];
}

/** What one consumer, at the version deployed in the environment, reads from the provider. */
export interface ConsumerContract {
  readonly consumer: string;
  readonly version: string;
  readonly reads: readonly string[];
}

export interface DeployCheck {
  readonly isDeployable: boolean;
  /** Consumers that would read a field the candidate no longer returns. */
  readonly broken: readonly { readonly consumer: string; readonly missing: readonly string[] }[];
}

/** Whether `candidate` can replace the running provider without breaking `deployed` consumers. */
export function canIDeploy(
  candidate: ProviderVersion,
  deployed: readonly ConsumerContract[],
): DeployCheck {
  const returned = new Set(candidate.fields);
  const broken = deployed
    .map((contract) => ({
      consumer: contract.consumer,
      missing: contract.reads.filter((field) => !returned.has(field)),
    }))
    .filter((entry) => entry.missing.length > 0);
  return { isDeployable: broken.length === 0, broken };
}

/** The provider versions of a field rename, each deployable on its own. */
export function renameSteps(
  current: ProviderVersion,
  from: string,
  to: string,
): { readonly expand: ProviderVersion; readonly contract: ProviderVersion } {
  const withoutOld = current.fields.filter((field) => field !== from);
  return {
    expand: { ...current, version: `${current.version}+expand`, fields: [...withoutOld, from, to] },
    contract: { ...current, version: `${current.version}+contract`, fields: [...withoutOld, to] },
  };
}
