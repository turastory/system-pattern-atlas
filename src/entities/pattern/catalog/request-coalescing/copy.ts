import type { Answer, SceneId } from "@/entities/pattern/catalog/request-coalescing/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the request-coalescing scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "요청 합치기 실행 기록",
    header: {
      none: "합치기 없음, 같은 키 요청 50개 동시",
      coalesce: "Group으로 합치기, 요청 50개 동시",
      slowLeader: "첫 원본 호출 3초, 100ms마다 요청",
      maxAge: "같은 조건에 MaxAge=500ms",
      error: "첫 원본 호출이 500, 400ms에 10개 더",
      nginxLock: "인스턴스 4개 앞에 proxy_cache_lock",
    } satisfies Record<SceneId, string>,
    requests: (count: number) => `요청 ${count}`,
    lane: "원본",
    calls: (count: number) => `원본 호출 ${count}`,
    legend: { own: "직접 호출", joined: "합류", error: "오류" } satisfies Record<Answer, string>,
    unit: { s: "초", ms: "ms" },
    outcome: {
      calls: (count: number) => `원본 호출 ${count}번`,
      errors: (count: number) => `오류 응답 ${count}번`,
      slow: (count: number) => `1초 넘게 기다린 요청 ${count}개`,
    },
  },
  en: {
    title: "Request coalescing runs",
    header: {
      none: "No coalescing, 50 requests for one key",
      coalesce: "Coalesced by the Group, 50 at once",
      slowLeader: "First origin call 3 s, a request every 100 ms",
      maxAge: "The same with MaxAge=500ms",
      error: "First origin call 500, 10 more at 400 ms",
      nginxLock: "proxy_cache_lock in front of 4 instances",
    } satisfies Record<SceneId, string>,
    requests: (count: number) => `${count} requests`,
    lane: "origin",
    calls: (count: number) => `origin calls ${count}`,
    legend: { own: "own call", joined: "joined", error: "error" } satisfies Record<Answer, string>,
    unit: { s: " s", ms: " ms" },
    outcome: {
      calls: (count: number) => `${count} origin calls`,
      errors: (count: number) => `${count} error responses`,
      slow: (count: number) => `${count} requests waited over 1 s`,
    },
  },
} as const satisfies Record<Locale, unknown>;
