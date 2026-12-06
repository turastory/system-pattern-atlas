import type { Answer, SceneId } from "@/entities/pattern/catalog/stale-while-revalidate/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the stale-while-revalidate scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "만료 값 먼저 응답 실행 기록",
    header: {
      plain: "max-age=2, 250ms마다 요청",
      burst: "max-age=2, 만료 뒤 요청 20개 동시",
      swr: "max-age=2, stale-while-revalidate=4",
      swrBurst: "stale-while-revalidate=4, 요청 20개 동시",
      pastWindow: "stale-while-revalidate=4, 8초 뒤 요청",
      staleIfError: "stale-if-error=30, 1초부터 원본 장애",
    } satisfies Record<SceneId, string>,
    latency: "지연",
    lane: "원본",
    seconds: (value: string) => `${value}초`,
    origin: (count: number) => `원본 요청 ${count}`,
    fail: "장애",
    legend: {
      hit: "캐시",
      stale: "옛 값",
      origin: "원본 대기",
      error: "오류",
    } satisfies Record<Answer, string>,
    outcome: {
      slow: (count: number) => `0.5초 넘게 기다린 요청 ${count}개`,
      origin: (count: number) => `원본 요청 ${count}번`,
      errors: (count: number) => `오류 응답 ${count}번`,
    },
  },
  en: {
    title: "Stale-while-revalidate runs",
    header: {
      plain: "max-age=2, a request every 250 ms",
      burst: "max-age=2, 20 requests at once after expiry",
      swr: "max-age=2, stale-while-revalidate=4",
      swrBurst: "stale-while-revalidate=4, 20 at once",
      pastWindow: "stale-while-revalidate=4, a request at 8 s",
      staleIfError: "stale-if-error=30, origin down from 1 s",
    } satisfies Record<SceneId, string>,
    latency: "latency",
    lane: "origin",
    seconds: (value: string) => `${value} s`,
    origin: (count: number) => `origin requests ${count}`,
    fail: "down",
    legend: {
      hit: "cache",
      stale: "stale",
      origin: "origin wait",
      error: "error",
    } satisfies Record<Answer, string>,
    outcome: {
      slow: (count: number) => `${count} requests waited over 0.5 s`,
      origin: (count: number) => `${count} origin requests`,
      errors: (count: number) => `${count} error responses`,
    },
  },
} as const satisfies Record<Locale, unknown>;
