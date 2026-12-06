import type { SceneId } from "@/entities/pattern/catalog/canary-release/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the canary-release scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "카나리 배포 로컬 실행 기록",
    header: {
      full: "400 req/s, 사용자 5,000명 전원이 오류 5%인 v2로",
      canary: "오류 5%인 v2를 사용자 일부에게, 2초마다 검사",
      sticky: "v2에 5%, 사용자 500명이 20초 동안 요청",
      latency: "v2에 5%, 오류는 같고 150ms 느림",
      noise: "검사 규칙 그대로, 비율마다 다섯 번씩",
    } satisfies Record<SceneId, string>,
    rows: {
      full: "전체 배포",
      share: (p: number) => `카나리 ${p}%`,
      bad: (p: number) => `나쁜 v2 ${p}%`,
      healthy: (p: number) => `멀쩡한 v2 ${p}%`,
      user: "사용자 ID로 배정",
      request: "요청마다 배정",
      errOnly: "오류율 검사만",
      p99: "p99 100ms 검사 추가",
    },
    rollback: "롤백",
    exposure: (users: string, errors: string) => `${users}명, 실패 ${errors}건`,
    rolledBack: (s: string, users: string) => `${s}초 롤백, ${users}명`,
    noRollback: (requests: string) => `롤백 없음, 느린 응답 ${requests}건`,
    rollbacks: (n: number, of: number) => `롤백 ${n}/${of}`,
    falseRollbacks: (n: number, of: number) => `잘못된 롤백 ${n}/${of}`,
    stickyOutcome: (canary: number, both: number) => `v2 ${canary}명, 둘 다 ${both}명`,
    legend: { stable: "v1만", canary: "v2만", both: "둘 다", error: "v2 오류" },
    axis: (s: number) => `${s}초`,
  },
  en: {
    title: "Canary release local runs",
    header: {
      full: "400 req/s, all 5,000 users on a v2 with 5% errors",
      canary: "The 5%-error v2 for some users, checked every 2 s",
      sticky: "5% on v2, 500 users sending for 20 s",
      latency: "5% on v2, same errors but 150 ms slower",
      noise: "Same check rule, five runs per share",
    } satisfies Record<SceneId, string>,
    rows: {
      full: "all at once",
      share: (p: number) => `canary ${p}%`,
      bad: (p: number) => `bad v2 ${p}%`,
      healthy: (p: number) => `healthy v2 ${p}%`,
      user: "assigned by user id",
      request: "assigned per request",
      errOnly: "error-rate check only",
      p99: "plus a p99 100 ms check",
    },
    rollback: "rollback",
    exposure: (users: string, errors: string) => `${users} users, ${errors} failed`,
    rolledBack: (s: string, users: string) => `rolled back ${s} s, ${users} users`,
    noRollback: (requests: string) => `no rollback, ${requests} slow`,
    rollbacks: (n: number, of: number) => `rolled back ${n}/${of}`,
    falseRollbacks: (n: number, of: number) => `false rollbacks ${n}/${of}`,
    stickyOutcome: (canary: number, both: number) => `${canary} on v2, ${both} on both`,
    legend: { stable: "v1 only", canary: "v2 only", both: "both", error: "v2 error" },
    axis: (s: number) => `${s} s`,
  },
} as const satisfies Record<Locale, unknown>;
