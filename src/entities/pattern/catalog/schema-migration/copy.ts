import type { SceneId } from "@/entities/pattern/catalog/schema-migration/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the schema-migration scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "스키마 마이그레이션 로컬 실행 기록",
    header: {
      ledger: "migrate.ts가 V1부터 V3까지 순서대로 적용",
      failure: "V3의 두 번째 문이 실패, 고쳐서 다시 실행",
      rewrite: "orders 100만 행, 초당 200건 중 DDL 하나",
      queue: "긴 트랜잭션 뒤에서 기다리는 ADD COLUMN",
      timeout: "lock_timeout = '200ms', 시도 사이 500ms",
      index: "인덱스 만들기, 읽기와 쓰기 따로",
    } satisfies Record<SceneId, string>,
    files: "마이그레이션 파일",
    ledger: "schema_migrations",
    edited: "V1 수정 varchar(320)",
    refused: (problem: string) => `실행 거부: ${problem}`,
    failure: {
      steps: ["문 1: ADD COLUMN plan", "문 2: INDEX (plan_id)", "ROLLBACK"],
      columns: "accounts 컬럼",
      ledger: (v: string) => `장부 ${v}`,
      rerun: "고친 V3 다시 실행",
      applied: "적용됨",
      stepError: "오류",
      rolledBack: "되돌림",
      kept: "plan 남음",
    },
    rows: {
      "sm/add-column": "ADD COLUMN note text",
      "sm/add-default": "DEFAULT 'new'",
      "sm/add-volatile": "DEFAULT gen_random_uuid()",
      "sm/alter-type": "TYPE bigint",
      "sm/add-notnull": "NOT NULL, 기본값 없음",
    } as Record<string, string>,
    rewriteOutcome: (ms: number, slow: number, rewrote: boolean) =>
      `${ms}ms${rewrote ? ", 재작성" : ""}, 느린 요청 ${slow}`,
    nullError: "ERROR: null 값 있음",
    lanes: { longTx: "긴 트랜잭션", alter: "ADD COLUMN", requests: "요청 지연(로그)" },
    queueOutcome: (slow: string, total: string, max: string) =>
      `느린 요청 ${slow}/${total}, 최대 ${max}ms`,
    timeoutOutcome: (attempt: number, max: number) => `${attempt}번째 시도 성공, 최대 ${max}ms`,
    indexRows: { plain: "CREATE INDEX", concurrent: "CREATE INDEX CONCURRENTLY" },
    indexOutcome: (ms: number, writes: number, reads: number) =>
      `${ms}ms, 느린 쓰기 ${writes}, 읽기 ${reads}`,
    legend: { read: "읽기", write: "쓰기", ddl: "DDL" },
    slowLine: "100ms",
    axis: (s: number) => `${s}초`,
    thumb: { ledger: "장부", wait: "대기" },
  },
  en: {
    title: "Schema migration local runs",
    header: {
      ledger: "migrate.ts applies V1 to V3 in order",
      failure: "V3's second statement fails; fixed and run again",
      rewrite: "One DDL on 1M rows of orders under 200 req/s",
      queue: "An ADD COLUMN waits behind a long transaction",
      timeout: "lock_timeout = '200ms', 500 ms between tries",
      index: "Building an index, reads and writes apart",
    } satisfies Record<SceneId, string>,
    files: "migration files",
    ledger: "schema_migrations",
    edited: "V1 edited varchar(320)",
    refused: (problem: string) => `refused: ${problem}`,
    failure: {
      steps: ["stmt 1: ADD COLUMN plan", "stmt 2: INDEX (plan_id)", "ROLLBACK"],
      columns: "accounts columns",
      ledger: (v: string) => `ledger ${v}`,
      rerun: "fixed V3 run again",
      applied: "applied",
      stepError: "error",
      rolledBack: "undone",
      kept: "plan stays",
    },
    rows: {
      "sm/add-column": "ADD COLUMN note text",
      "sm/add-default": "DEFAULT 'new'",
      "sm/add-volatile": "DEFAULT gen_random_uuid()",
      "sm/alter-type": "TYPE bigint",
      "sm/add-notnull": "NOT NULL, no default",
    } as Record<string, string>,
    rewriteOutcome: (ms: number, slow: number, rewrote: boolean) =>
      `${ms} ms${rewrote ? ", rewrite" : ""}, ${slow} slow`,
    nullError: "ERROR: null values",
    lanes: { longTx: "long transaction", alter: "ADD COLUMN", requests: "request latency (log)" },
    queueOutcome: (slow: string, total: string, max: string) =>
      `${slow} of ${total} slow, max ${max} ms`,
    timeoutOutcome: (attempt: number, max: number) =>
      `attempt ${attempt} went through, max ${max} ms`,
    indexRows: { plain: "CREATE INDEX", concurrent: "CREATE INDEX CONCURRENTLY" },
    indexOutcome: (ms: number, writes: number, reads: number) =>
      `${ms} ms, ${writes} slow writes, ${reads} reads`,
    legend: { read: "read", write: "write", ddl: "DDL" },
    slowLine: "100 ms",
    axis: (s: number) => `${s} s`,
    thumb: { ledger: "ledger", wait: "wait" },
  },
} as const satisfies Record<Locale, unknown>;
