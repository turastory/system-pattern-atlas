// Values copied from the recorded run in evidence/verify/tcp-handshake/results.tsv
// (research/verify/tcp-handshake/run.sh, 2026-12-07): two nginx:stable-alpine containers with
// `tc qdisc netem delay 25ms` on each side (50 ms round trip), Linux 6.8. verifiedRun.test.ts
// checks every value against that file.

export const TCP_RUN = {
  date: "2026-12-07",
  image: "nginx:stable-alpine",
  kernel: "6.8.0-117-generic",
  rttMs: 50,
  somaxconn: 8,
  /** Medians of 20 runs each. */
  connectMs: 51.8,
  newConnectionRequestMs: 104.2,
  reusedConnectionRequestMs: 52.3,
  /** Server stops calling accept() for 3 s; a new connection every 50 ms. */
  burst3s: { stallMs: 3000, connections: 40, listenOverflows: 67 },
  /** Server stops calling accept() for 9 s; a new connection every 100 ms. */
  burst9s: { stallMs: 9000, connections: 30, listenOverflows: 128 },
  churn: {
    connections: 300,
    timeWaitBefore: 74,
    timeWaitAfter: 373,
    timeWaitAfter70s: 0,
  },
  portRange: [32768, 60999] as const,
} as const;

/** burst-3s: [startMs, connectMs, firstByteMs] per connection, in start order. */
export const BURST_3S: readonly (readonly [number, number, number])[] = [
  [0.0, 50.4, 102.5],
  [50.4, 52.3, 2952.1],
  [102.5, 51.3, 2900.0],
  [150.5, 51.7, 2852.0],
  [202.3, 51.7, 2800.3],
  [250.1, 50.9, 2752.4],
  [300.3, 51.3, 2702.2],
  [350.5, 50.6, 2652.1],
  [400.8, 53.2, 2601.8],
  [450.5, 51.7, 2552.0],
  [502.1, 3101.3, 3152.4],
  [550.7, 3115.9, 3168.7],
  [601.2, 3129.4, 3180.5],
  [650.5, 3150.0, 3196.4],
  [701.1, 3157.1, 3207.4],
  [750.9, 3106.9, 3157.6],
  [801.1, 3120.6, 3173.9],
  [851.6, 3134.3, 3185.3],
  [901.2, 2124.8, 2175.3],
  [951.0, 2142.9, 2196.9],
  [1000.1, 2093.7, 2147.7],
  [1050.5, 2105.3, 2156.3],
  [1100.3, 2119.0, 2169.8],
  [1151.0, 2130.5, 2182.0],
  [1200.5, 2081.0, 2132.5],
  [1251.2, 2095.3, 2146.8],
  [1301.3, 2110.2, 2161.7],
  [1350.1, 2123.6, 2176.3],
  [1400.5, 2137.4, 2188.9],
  [1451.6, 2086.3, 2137.7],
  [1502.2, 2101.1, 2152.3],
  [1550.7, 2116.0, 2168.8],
  [1600.1, 2130.5, 2181.5],
  [1651.2, 2079.4, 2130.4],
  [1700.6, 2094.8, 2146.3],
  [1751.4, 2106.8, 2157.1],
  [1800.4, 2121.5, 2174.6],
  [1850.1, 2135.8, 2186.9],
  [1900.5, 2085.5, 2136.5],
  [1952.5, 1073.6, 1124.0],
];

/** burst-9s: [startMs, connectMs, firstByteMs] per connection, in start order. */
export const BURST_9S: readonly (readonly [number, number, number])[] = [
  [0.0, 51.5, 102.6],
  [101.6, 53.2, 8904.9],
  [203.9, 51.1, 8802.6],
  [300.5, 51.5, 8706.1],
  [400.2, 51.9, 8606.3],
  [503.5, 52.6, 8503.1],
  [600.5, 51.8, 8406.1],
  [701.5, 52.3, 8305.1],
  [800.3, 50.8, 8206.2],
  [901.2, 50.7, 8105.4],
  [1000.2, 11281.6, 11334.5],
  [1100.8, 11242.4, 11293.9],
  [1200.9, 11272.9, 11325.3],
  [1300.1, 11237.6, 11288.2],
  [1400.6, 11266.6, 11318.9],
  [1500.8, 11289.9, 11340.7],
  [1600.2, 11255.0, 11307.0],
  [1701.7, 11282.1, 11334.3],
  [1800.6, 7215.4, 7266.7],
  [1901.5, 7244.1, 7295.4],
  [2000.1, 7209.5, 7261.2],
  [2100.8, 7234.9, 7286.5],
  [2200.1, 7201.5, 7252.7],
  [2301.0, 7228.0, 7279.4],
  [2402.1, 7255.9, 7306.8],
  [2501.1, 7218.5, 7270.2],
  [2601.3, 7246.0, 7296.4],
  [2702.4, 7209.0, 7261.7],
  [2800.7, 7238.8, 7290.2],
  [2901.0, 7202.7, 7253.4],
];

/** A burst row: when it started (ms after accept() stopped), connect() time, first byte time. */
export function burstRow(row: readonly [number, number, number]) {
  return { startMs: row[0], connectMs: row[1], firstByteMs: row[2] };
}
