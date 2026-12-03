import type { Locale } from "@/shared/i18n/locale";

/** Words on the queue-based load leveling scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "큐 기반 부하 평준화 시뮬레이션",
    tasks: "태스크",
    store: "저장소",
    rate: (value: number) => `${value}/s`,
    queue: (count: number) => `큐 ${count}`,
    more: (count: number) => `+${count}`,
    maxLength: (value: number) => `x-max-length ${value}`,
    consumers: (count: number) => `소비자 ${count}`,
    failed: (rate: number) => `실패 ${rate}/s`,
    nack: (rate: number) => `nack ${rate}/s`,
    chart: { queue: "큐 길이", failed: "실패, 초당" },
    seconds: (value: number) => `${value}s`,
    caption: {
      failing: "용량을 넘는 요청 실패",
      filling: "큐에 쌓이는 중",
      draining: "큐 비우는 중",
      rejecting: "가득 찬 큐가 nack",
      scaling: "소비자 늘리는 중",
      steady: "정상",
    },
    outcome: {
      failed: (failed: number) => `실패 ${failed}`,
      wait: (failed: number, waitMs: number) =>
        `실패 ${failed}, 최대 대기 ${(waitMs / 1000).toFixed(1)}s`,
      backlog: (queue: number, waitMs: number) =>
        `큐 ${queue}, 최대 대기 ${(waitMs / 1000).toFixed(1)}s`,
      nack: (rejected: number, waitMs: number) =>
        `nack ${rejected}, 최대 대기 ${(waitMs / 1000).toFixed(1)}s`,
      scaled: (consumers: number, peak: number) => `소비자 ${consumers}, 저장소 최대 ${peak}/s`,
    },
  },
  en: {
    title: "Queue-based load leveling simulation",
    tasks: "Tasks",
    store: "Store",
    rate: (value: number) => `${value}/s`,
    queue: (count: number) => `queue ${count}`,
    more: (count: number) => `+${count}`,
    maxLength: (value: number) => `x-max-length ${value}`,
    consumers: (count: number) => `${count} consumers`,
    failed: (rate: number) => `failed ${rate}/s`,
    nack: (rate: number) => `nack ${rate}/s`,
    chart: { queue: "queue length", failed: "failed per second" },
    seconds: (value: number) => `${value}s`,
    caption: {
      failing: "requests over capacity fail",
      filling: "queue filling",
      draining: "queue draining",
      rejecting: "full queue nacks",
      scaling: "adding consumers",
      steady: "steady",
    },
    outcome: {
      failed: (failed: number) => `failed ${failed}`,
      wait: (failed: number, waitMs: number) =>
        `failed ${failed}, longest wait ${(waitMs / 1000).toFixed(1)} s`,
      backlog: (queue: number, waitMs: number) =>
        `queue ${queue}, longest wait ${(waitMs / 1000).toFixed(1)} s`,
      nack: (rejected: number, waitMs: number) =>
        `nack ${rejected}, longest wait ${(waitMs / 1000).toFixed(1)} s`,
      scaled: (consumers: number, peak: number) => `${consumers} consumers, store peak ${peak}/s`,
    },
  },
} as const satisfies Record<Locale, unknown>;
