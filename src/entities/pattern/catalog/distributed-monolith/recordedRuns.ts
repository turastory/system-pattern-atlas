// Values copied from the recorded run in evidence/verify/distributed-monolith/results.tsv
// (research/verify/distributed-monolith/run.sh, 2026-12-09): the site snippet's seeded model
// (snippets/distributed-monolith/coupling.go, seed 2020) under go test on one machine, and
// actionlint 1.7.7 on the snippet's payment-deploy.yml. The model's numbers are a simulation,
// not measurements of real systems. recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-09",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  params: {
    seed: 2020,
    changes: 200,
    contractChanges: 87,
    readShare: 0.4,
    requests: 10_000,
    failRate: 0.01,
  },
  monolith: {
    meanTouched: 2.74,
    deploys: 548,
    releases: 200,
    lockstepReleases: 87,
    maxRelease: 5,
    accepted: 9_510,
    acceptedPct: 95.1,
    notifyDownAccepted: 0,
  },
  bounded: {
    meanTouched: 1.73,
    deploys: 419,
    releases: 419,
    lockstepReleases: 0,
    maxRelease: 1,
    accepted: 9_701,
    acceptedPct: 97.01,
    deferred: 191,
    notifyDownAccepted: 9_701,
    notifyDownDeferred: 9_803,
  },
  actionlint: "1.7.7",
} as const;
