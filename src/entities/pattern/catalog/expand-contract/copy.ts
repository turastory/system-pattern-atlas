import type { SceneId } from "@/entities/pattern/catalog/expand-contract/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the expand-contract scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "확장 후 축소 로컬 실행 기록",
    header: {
      "one-step": "슬롯 4개에 초당 200건, RENAME 뒤 v1에서 v4로",
      expand: "full_name 추가, v1에서 v2(양쪽에 쓰기)로",
      backfill: "백필을 언제 돌리는지에 따라 남는 행",
      batch: "사용자 100만 행 백필, v2가 초당 200건 갱신",
      migrate: "읽기를 v3로 옮기고, v2로 1초 롤백",
      contract: "v4로 옮긴 뒤 DROP COLUMN name",
    } satisfies Record<SceneId, string>,
    slot: (i: number) => `슬롯 ${i + 1}`,
    errors: "실패한 요청",
    marks: {
      rename: "RENAME",
      expand: "확장",
      backfill: "백필",
      rollback: "롤백",
      drop: "DROP",
    },
    failedOf: (errors: string, total: string) => `실패 ${errors}/${total}`,
    backfillRows: { late: "v1이 모두 내려간 뒤", early: "v1 슬롯 셋이 남았을 때" },
    rightAfter: "백필 직후",
    afterRollout: "롤아웃 뒤",
    mismatch: (empty: number, differ: number) => `빈 ${empty}, 다름 ${differ}`,
    batchRow: (size: string, batches: string) => `배치 ${size}, ${batches}번`,
    batchOutcome: (total: string, longest: string, slow: number, lag: string) =>
      `${total}ms, 최대 배치 ${longest}ms, 느린 갱신 ${slow}, 지연 ${lag}MB`,
    axis: (s: number) => `${s}초`,
    thumb: { users: "users", slots: "앱" },
  },
  en: {
    title: "Expand and contract local runs",
    header: {
      "one-step": "Four slots, 200 req/s, RENAME then v1 to v4",
      expand: "full_name added, v1 to v2 (writes both)",
      backfill: "Rows left over, by when the backfill runs",
      batch: "Backfill of 1M users, v2 updating 200 a second",
      migrate: "Reads move to v3, then a 1 s rollback to v2",
      contract: "DROP COLUMN name after the move to v4",
    } satisfies Record<SceneId, string>,
    slot: (i: number) => `slot ${i + 1}`,
    errors: "failed requests",
    marks: {
      rename: "RENAME",
      expand: "expand",
      backfill: "backfill",
      rollback: "rollback",
      drop: "DROP",
    },
    failedOf: (errors: string, total: string) => `${errors} of ${total} failed`,
    backfillRows: { late: "after the last v1 is gone", early: "with three v1 slots left" },
    rightAfter: "right after",
    afterRollout: "after rollout",
    mismatch: (empty: number, differ: number) => `${empty} empty, ${differ} differ`,
    batchRow: (size: string, batches: string) => `batches of ${size}, ${batches} runs`,
    batchOutcome: (total: string, longest: string, slow: number, lag: string) =>
      `${total} ms, longest ${longest} ms, ${slow} slow, lag ${lag} MB`,
    axis: (s: number) => `${s} s`,
    thumb: { users: "users", slots: "app" },
  },
} as const satisfies Record<Locale, unknown>;
