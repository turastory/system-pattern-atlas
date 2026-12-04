import type { Outcome, SceneId } from "@/entities/pattern/catalog/replication-lag/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the replication-lag scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "복제 지연 실행 기록",
    nodes: { postgresql: ["primary", "r1"], mysql: ["source", "replica"] },
    feedbackNode: "r2",
    limit: "max_standby_streaming_delay 5s",
    workers: (count: string) => `워커 ${count}`,
    marks: {
      begin: "UPDATE 시작",
      commit: "커밋",
      applied: "적용 끝",
      "query-start": "쿼리 시작",
      vacuum: "VACUUM",
      "query-canceled": "쿼리 취소",
      "query-done": "쿼리 끝",
      "vacuum-again": "다시 VACUUM",
    } as Record<string, string>,
    captions: {
      steady: "초당 약 40번 커밋하는 동안",
      idle: "커밋이 멈춘 뒤",
      "mysql-big-tx": "300만 행 UPDATE",
      conflict: "r1에서 15초 쿼리",
      feedback: "r2에서 8초 쿼리",
      workers: "트랜잭션 48000개 적용",
    } satisfies Record<SceneId, string>,
    outcome: {
      "caught-up": "바로 따라옴",
      "measure-null": "replay_lag는 NULL",
      "lag-spike": "지연이 쌓임",
      "query-canceled": "쿼리 취소",
      "dead-rows-kept": "죽은 행 남김",
    } satisfies Record<Outcome, string>,
  },
  en: {
    title: "Recorded replication lag run",
    nodes: { postgresql: ["primary", "r1"], mysql: ["source", "replica"] },
    feedbackNode: "r2",
    limit: "max_standby_streaming_delay 5s",
    workers: (count: string) => `${count} workers`,
    marks: {
      begin: "UPDATE starts",
      commit: "commit",
      applied: "applied",
      "query-start": "query starts",
      vacuum: "VACUUM",
      "query-canceled": "query canceled",
      "query-done": "query done",
      "vacuum-again": "VACUUM again",
    } as Record<string, string>,
    captions: {
      steady: "About 40 commits a second",
      idle: "After commits stop",
      "mysql-big-tx": "UPDATE of 3M rows",
      conflict: "15 s query on r1",
      feedback: "8 s query on r2",
      workers: "Applying 48,000 transactions",
    } satisfies Record<SceneId, string>,
    outcome: {
      "caught-up": "Keeps up",
      "measure-null": "replay_lag is NULL",
      "lag-spike": "Lag builds up",
      "query-canceled": "Query canceled",
      "dead-rows-kept": "Dead rows kept",
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;
