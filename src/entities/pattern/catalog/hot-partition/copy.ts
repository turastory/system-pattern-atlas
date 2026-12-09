import type { Locale } from "@/shared/i18n/locale";

/** Words on the hot partition scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "핫 파티션 시뮬레이션",
    client: "클라이언트",
    partition: (index: number) => `파티션 ${index + 1}`,
    range: (index: number, partitions: number) =>
      index === partitions - 1 ? "id 끝 구간" : `id 구간 ${index + 1}`,
    rate: (value: number) => `${value}/s`,
    limit: (value: number) => `한도 ${value}`,
    throttled: (value: number) => `거절 ${value}/s`,
    writes: (rate: number) => `쓰기 ${rate}/s`,
    caption: {
      even: "키가 고르게 흩어짐",
      hot: "인기 키가 한 파티션에 몰림",
      range: "새 id가 마지막 구간에 몰림",
      adapted: "적응형 용량이 한도를 올림",
      capped: "파티션 최대에 막힘",
      split: "접미사로 나눈 키가 흩어짐",
    },
    outcome: (value: number) => (value === 0 ? "거절 없음" : `초당 ${value}건 거절`),
    run: {
      title: "Redis Cluster 실측: 마스터별 INCR",
      header: (version: string) => `Redis ${version} 마스터 3대, 초당 9,000건`,
      scenarios: { uniform: "고른 키", hot: "핫 키 70%", split: "접미사 16개" },
      p50: (ms: number) => `p50 ${ms}ms`,
      outcome: "핫 키의 마스터만 밀리고, 같은 마스터의 다른 키도 느려짐",
    },
  },
  en: {
    title: "Hot partition simulation",
    client: "Client",
    partition: (index: number) => `Partition ${index + 1}`,
    range: (index: number, partitions: number) =>
      index === partitions - 1 ? "last id range" : `id range ${index + 1}`,
    rate: (value: number) => `${value}/s`,
    limit: (value: number) => `limit ${value}`,
    throttled: (value: number) => `rejected ${value}/s`,
    writes: (rate: number) => `writes ${rate}/s`,
    caption: {
      even: "keys spread evenly",
      hot: "a popular key lands on one partition",
      range: "new ids land on the last range",
      adapted: "adaptive capacity raises the limit",
      capped: "stopped at the partition maximum",
      split: "suffixed keys spread out",
    },
    outcome: (value: number) =>
      value === 0 ? "nothing throttled" : `${value} throttled per second`,
    run: {
      title: "Recorded Redis Cluster run: INCR per master",
      header: (version: string) => `Redis ${version}, 3 masters, 9,000 writes/s`,
      scenarios: { uniform: "even keys", hot: "hot key 70%", split: "16 suffixes" },
      p50: (ms: number) => `p50 ${ms}ms`,
      outcome: "The hot key's master falls behind, and its other keys too",
    },
  },
} as const satisfies Record<Locale, unknown>;
