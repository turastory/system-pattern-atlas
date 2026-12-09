// Values copied from the recorded runs in evidence/verify/end-to-end-principle/results.tsv
// (research/verify/end-to-end-principle/run.sh, 2026-12-09). An in-process Go model run inside
// go test on one machine (Apple M4 Pro), deterministic for its seed: files of 256-byte packets move
// over 4 links and 3 gateways with real CRC-32 hop checks and a real SHA-256 end-to-end check (the
// site snippet's SendVerified). recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-09",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  model: {
    seed: 1984,
    files: 200,
    packets: 64,
    packetBytes: 256,
    hops: 4,
    gateways: 3,
    pLink: 0.01,
    pNode: 0.0005,
  },
  strategies: {
    hop: {
      corruptDelivered: 18,
      attempts: 200,
      meanAttempts: 1.0,
      linkSends: 51727,
      hopResends: 527,
      costRatio: 1.01,
    },
    e2e: {
      corruptDelivered: 0,
      attempts: 2822,
      meanAttempts: 14.11,
      maxAttempts: 99,
      linkSends: 722432,
      hopResends: 0,
      costRatio: 14.11,
    },
    both: {
      corruptDelivered: 0,
      attempts: 229,
      meanAttempts: 1.15,
      maxAttempts: 3,
      linkSends: 59192,
      hopResends: 568,
      costRatio: 1.16,
    },
  },
  /** Files expected to arrive corrupt with hop checks only: 200 (1 - (1 - pNode)^(3 x 64)). */
  hopPredictedCorrupt: 18.3,
  sizes: [4, 8, 16, 32, 64],
  length: {
    e2e: {
      meanAttempts: [1.11, 1.46, 1.97, 3.96, 14.11],
      predicted: [1.18, 1.4, 1.95, 3.8, 14.42],
      errorPct: [6.1, 4.6, 0.8, 4.3, 2.2],
    },
    both: {
      meanAttempts: [1.01, 1.01, 1.02, 1.05, 1.15],
      predicted: [1.01, 1.01, 1.02, 1.05, 1.1],
      errorPct: [0.4, 0.3, 0.4, 0.1, 4.0],
    },
  },
  ack: {
    packets: 16,
    pCrash: 0.05,
    pAckLoss: 0.05,
    deliveryAck: { senderDone: 200, lost: 17, duplicates: 0, attempts: 200 },
    e2eAck: { senderDone: 200, lost: 0, duplicates: 7, attempts: 224 },
    e2eAckDedup: { senderDone: 200, lost: 0, duplicates: 0, attempts: 224 },
  },
} as const;
