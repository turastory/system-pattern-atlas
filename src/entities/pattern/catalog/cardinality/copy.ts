import type { SceneId } from "@/entities/pattern/catalog/cardinality/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the cardinality scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "지표 카디널리티 로컬 실행 기록",
    thumbTitle: "user_id 값 수에 따라 늘어나는 시계열",
    header: {
      series: "http_requests_total{route, status}",
      explode: "user_id 라벨을 더하고 값 수를 늘림",
      histogram: "user_id 10,000개, 지연 히스토그램을 더함",
      template: "경로 10,000개를 route 라벨에",
      limit: "user_id 10,000개, sample_limit 5000",
    } satisfies Record<SceneId, string>,
    seriesOutcome: (n: number) => `시계열 ${n}개 = 3 x 2`,
    users: (n: string) => `user_id ${n}개`,
    series: (n: string) => `시계열 ${n}`,
    costs: (rss: string, scrape: string, query: string) =>
      `메모리 ${rss}, 수집 ${scrape}, 쿼리 ${query}`,
    costsP99: (rss: string, scrape: string, query: string) =>
      `메모리 ${rss}, 수집 ${scrape}, p99 쿼리 ${query}`,
    rows: {
      counter: "카운터만",
      classic: "+ 고전 히스토그램",
      native: "+ 네이티브 히스토그램",
      raw: "원래 경로",
      template: "경로 템플릿",
    },
    rawExample: "route=/users/48213",
    templateExample: "route=/users/{id}",
    scrape: "스크레이프",
    limitOutcome: (samples: string, limit: string) => `샘플 ${samples}개 > 한도 ${limit}`,
    limitStored: (series: number, up: number) => `저장된 앱 시계열 ${series}개, up ${up}`,
    limitHead: (head: string, base: string) => `head 시계열 ${head} (기준 ${base})`,
    axis: (s: number) => `${s}초`,
  },
  en: {
    title: "Metric cardinality local runs",
    thumbTitle: "Series growing with the number of user_id values",
    header: {
      series: "http_requests_total{route, status}",
      explode: "A user_id label added, with more and more values",
      histogram: "10,000 user ids, with a latency histogram added",
      template: "10,000 paths in the route label",
      limit: "10,000 user ids, sample_limit 5000",
    } satisfies Record<SceneId, string>,
    seriesOutcome: (n: number) => `${n} series = 3 x 2`,
    users: (n: string) => `${n} user ids`,
    series: (n: string) => `${n} series`,
    costs: (rss: string, scrape: string, query: string) =>
      `memory ${rss}, scrape ${scrape}, query ${query}`,
    costsP99: (rss: string, scrape: string, query: string) =>
      `memory ${rss}, scrape ${scrape}, p99 query ${query}`,
    rows: {
      counter: "counter only",
      classic: "+ classic histogram",
      native: "+ native histogram",
      raw: "raw path",
      template: "route template",
    },
    rawExample: "route=/users/48213",
    templateExample: "route=/users/{id}",
    scrape: "scrape",
    limitOutcome: (samples: string, limit: string) => `${samples} samples > limit ${limit}`,
    limitStored: (series: number, up: number) => `app series stored ${series}, up ${up}`,
    limitHead: (head: string, base: string) => `head series ${head} (base ${base})`,
    axis: (s: number) => `${s} s`,
  },
} as const satisfies Record<Locale, unknown>;
