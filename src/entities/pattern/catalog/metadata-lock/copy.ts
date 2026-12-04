import type { Locale } from "@/shared/i18n/locale";

/** Words on the metadata lock scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "메타데이터 잠금 시뮬레이션",
    observed: (engine: string) => `${engine}에서 관찰`,
    roles: { A: "열린 트랜잭션", B: "DDL", C: "SELECT", D: "UPDATE" },
    waiting: "대기",
    waitingNow: (count: number) => `${count}개 세션 대기`,
    events: {
      read: "A가 읽고 트랜잭션을 열어 둠",
      request: "B의 ALTER가 배타 잠금을 기다림",
      build: "B가 인덱스를 만드는 중, 쓰기는 진행",
      endWait: "B가 끝에서 배타 잠금을 기다림",
      queued: (name: string) => `${name}가 B 뒤에 줄 섬`,
      ran: (name: string) => `${name}가 바로 끝남`,
      commit: "A가 COMMIT",
      timeout: (code: string) => `B가 ${code}로 물러남`,
    },
    ends: {
      queued: (ms: number) => `A의 COMMIT 뒤 모두 끝남, 최대 ${ms}ms 대기`,
      "gave-up": (code: string) => `B는 ${code}, 뒤의 쿼리는 A가 열린 채 진행`,
      "end-wait": (ms: number) => `B는 끝에서 ${ms}ms 대기`,
    },
  },
  en: {
    title: "Metadata lock simulation",
    observed: (engine: string) => `observed on ${engine}`,
    roles: { A: "open transaction", B: "DDL", C: "SELECT", D: "UPDATE" },
    waiting: "waiting",
    waitingNow: (count: number) => `${count} ${count === 1 ? "session" : "sessions"} waiting`,
    events: {
      read: "A reads and leaves its transaction open",
      request: "B's ALTER waits for the exclusive lock",
      build: "B builds the index, writes go on",
      endWait: "B waits for the exclusive lock at the end",
      queued: (name: string) => `${name} queues behind B`,
      ran: (name: string) => `${name} ran at once`,
      commit: "A commits",
      timeout: (code: string) => `B gives up with ${code}`,
    },
    ends: {
      queued: (ms: number) => `all done after A's COMMIT, longest wait ${ms} ms`,
      "gave-up": (code: string) => `B got ${code}; the queue ran with A still open`,
      "end-wait": (ms: number) => `B waited ${ms} ms at the end`,
    },
  },
} as const satisfies Record<Locale, unknown>;
