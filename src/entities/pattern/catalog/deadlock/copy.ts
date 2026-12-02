import type { Locale } from "@/shared/i18n/locale";

/** Words on the deadlock stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "교착 상태 시뮬레이션",
    wait: "대기",
    rowsChanged: (rows: number) => `${rows}행 변경`,
    account: (id: number) => `id ${id}`,
    total: (sum: number) => `합계 ${sum}`,
    outcome: {
      running: "결과",
      waiting: "결과",
      cycle: "결과",
      deadlock: "순환을 깬 시간",
      timeout: "교착 감지 꺼짐",
      queued: "결과",
    },
    values: {
      running: "-",
      waiting: "대기",
      cycle: "순환 대기",
      timeout: "1205",
      queued: "교착 없음",
    },
    sub: {
      cycle: "서로의 행을 기다림",
      queued: (session: string) => `${session}가 COMMIT까지 기다림`,
    },
    ends: { deadlock: "교착 오류 뒤 재시도", timeout: "두 문장 1205", queued: "교착 없음" },
    observed: (version: string) => `${version}에서 관찰`,
  },
  en: {
    title: "Deadlock simulation",
    wait: "wait",
    rowsChanged: (rows: number) => `${rows} ${rows === 1 ? "row" : "rows"} changed`,
    account: (id: number) => `id ${id}`,
    total: (sum: number) => `total ${sum}`,
    outcome: {
      running: "Outcome",
      waiting: "Outcome",
      cycle: "Outcome",
      deadlock: "Cycle broken after",
      timeout: "Detection off",
      queued: "Outcome",
    },
    values: {
      running: "-",
      waiting: "Waiting",
      cycle: "Wait cycle",
      timeout: "1205",
      queued: "No deadlock",
    },
    sub: {
      cycle: "each waits for the other's row",
      queued: (session: string) => `${session} waited for COMMIT`,
    },
    ends: {
      deadlock: "deadlock error, then retry",
      timeout: "1205 on both statements",
      queued: "no deadlock",
    },
    observed: (version: string) => `observed on ${version}`,
  },
} as const satisfies Record<Locale, unknown>;
