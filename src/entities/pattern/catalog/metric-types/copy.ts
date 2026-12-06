import type { SceneId } from "@/entities/pattern/catalog/metric-types/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the metric-types scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "지표 유형 로컬 실행 기록",
    thumbTitle: "세 인스턴스의 지연을 합친 히스토그램과 요약 p99 평균",
    header: {
      gauge: "초당 20건, 7초마다 300건 몰림, 5초마다 수집",
      counter: "같은 부하, 30초에 앱 재시작",
      summary: "인스턴스 셋의 요약이 낸 p99",
      histogram: "10ms 버킷 히스토그램 셋을 le로 합침",
      buckets: "300ms 근처 10,000건, 같은 데이터의 버킷 둘",
      native: "인스턴스 하나의 지연 지표가 만든 시계열 수",
    } satisfies Record<SceneId, string>,
    served: "실제 처리",
    gaugeLine: "게이지 표본",
    caught: "잡힌 몰림",
    gaugeOutcome: (estimate: string, actual: string) =>
      `게이지 추정 ${estimate}건, 실제 ${actual}건`,
    restart: "재시작",
    counterOutcome: (adjusted: string, actual: string) =>
      `리셋 보정 ${adjusted}건, 실제 ${actual}건`,
    naive: (value: string) => `끝 값 빼기 처음 값 ${value}건`,
    lost: (n: number) => `수집 전 유실 ${n}건`,
    instance: (i: string) => `인스턴스 ${i}`,
    avgP99: "p99 평균",
    trueP99: "실제 전체 p99",
    mergedP99: "합친 히스토그램 p99",
    sqrtAxis: "막대 높이는 건수의 제곱근",
    coarse: "기본 버킷 (0.25, 0.5]",
    fine: "10ms 버킷",
    truth: "실제",
    seriesTitle: "시계열 수",
    estimateTitle: (truth: string) => `p99 추정, 실제 ${truth}`,
    kinds: { summary: "요약", coarse: "기본 버킷", fine: "10ms 버킷", native: "네이티브" },
    axisS: (s: number) => `${s}초`,
  },
  en: {
    title: "Metric types local runs",
    thumbTitle: "Three instances' latencies merged into one histogram, and the average summary p99",
    header: {
      gauge: "20 req/s, 300 more every 7 s, scraped every 5 s",
      counter: "Same load, the app restarts at 30 s",
      summary: "p99 from each of three instances' summaries",
      histogram: "Three 10 ms-bucket histograms summed by le",
      buckets: "10,000 near 300 ms, same data in two layouts",
      native: "Series one instance's latency metric became",
    } satisfies Record<SceneId, string>,
    served: "served",
    gaugeLine: "gauge samples",
    caught: "burst caught",
    gaugeOutcome: (estimate: string, actual: string) =>
      `gauge estimate ${estimate}, served ${actual}`,
    restart: "restart",
    counterOutcome: (adjusted: string, actual: string) =>
      `reset-adjusted ${adjusted}, served ${actual}`,
    naive: (value: string) => `last minus first ${value}`,
    lost: (n: number) => `${n} lost before a scrape`,
    instance: (i: string) => `instance ${i}`,
    avgP99: "average p99",
    trueP99: "true overall p99",
    mergedP99: "merged histogram p99",
    sqrtAxis: "bar height: square root of the count",
    coarse: "default bucket (0.25, 0.5]",
    fine: "10 ms buckets",
    truth: "true",
    seriesTitle: "time series",
    estimateTitle: (truth: string) => `p99 estimate, true ${truth}`,
    kinds: { summary: "summary", coarse: "default", fine: "10 ms", native: "native" },
    axisS: (s: number) => `${s} s`,
  },
} as const satisfies Record<Locale, unknown>;
