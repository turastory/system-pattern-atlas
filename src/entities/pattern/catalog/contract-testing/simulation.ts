/*
 * The scenes replay the recorded runs (recordedRuns.ts): order-web and order-api in four releases,
 * each release run through the provider's unit tests, the consumer's stub tests, the real call, a
 * Fowler-style check of the stub against the running provider, and Pact provider verification.
 * Nothing here is random; the helpers below say what each scene shows and must end on.
 *
 * Thumbnail scenario (THUMBNAIL): order-web's pact file travels to order-api's build. Releases v1
 * to v4 are verified one after another: v1 passes, v2 (totalCents renamed) turns red with
 * "totalCents" missing, v3 and v4 pass. The viewer should notice that the break shows up in the
 * provider's build, before anything is deployed.
 */
import {
  FAILED,
  RECORDED,
  RELEASES,
  type Release,
  type Suite,
} from "@/entities/pattern/catalog/contract-testing/recordedRuns";

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_200 } as const;

export type SceneId = "stub" | "real" | "stubcheck" | "pact" | "gap";

export function passed(release: Release, suite: Suite): boolean {
  return FAILED[release][suite] === 0;
}

/** Releases verified by `share` (0 to 1) of a scene that verifies them one after another. */
export function verifiedBy(share: number): readonly Release[] {
  const count = Math.max(0, Math.min(RELEASES.length, Math.floor(share * (RELEASES.length + 0.5))));
  return RELEASES.slice(0, count);
}

/** Calls order-web makes that the pact file covers, out of all its calls. */
export function coverage(): { readonly covered: number; readonly calls: number } {
  return { covered: RECORDED.pactFile.interactions, calls: RECORDED.consumerCalls.length };
}

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "stub":
      // Both teams' own suites pass against the breaking release; the real call does not.
      return ok(
        passed("v2", "provider_unit") &&
          passed("v2", "consumer_stub") &&
          RECORDED.realGet.v2 === "NaN KRW",
      );
    case "real":
      return ok(
        !passed("v2", "real_call") && passed("v1", "real_call") && passed("v3", "real_call"),
      );
    case "stubcheck":
      // The stub check catches v2 and v4, but only against a provider that is already running.
      return ok(
        !passed("v2", "stub_check") && !passed("v4", "stub_check") && passed("v3", "stub_check"),
      );
    case "pact":
      return ok(
        RELEASES.every((r) => passed(r, "pact_verify") === (r !== "v2")) &&
          RECORDED.pactFile.fields.length === 3,
      );
    case "gap": {
      const { covered, calls } = coverage();
      return ok(
        covered < calls &&
          passed("v4", "pact_verify") &&
          !passed("v4", "real_call") &&
          RECORDED.medianMs.pact_verify > RECORDED.medianMs.provider_unit,
      );
    }
  }
}
