import type { LaneId, SceneId } from "@/entities/pattern/catalog/write-behind/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the write-behind scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "라이트 비하인드 실행 기록",
    header: {
      through: "쓰기마다 PostgreSQL 커밋 후 응답",
      buffer: "앱 메모리 큐, 500ms마다 플러시",
      kill: "같은 실행, 앱을 SIGKILL",
      stream: "Redis 스트림 큐, 앱을 죽였다 재시작",
    } satisfies Record<SceneId, string>,
    lane: { app: "앱", queue: "대기", pg: "PG" } satisfies Record<LaneId, string>,
    counter: (acked: number, rows: number) => `응답 ${acked}, DB 행 ${rows}`,
    killed: "SIGKILL",
    restarted: "재시작",
    seconds: (seconds: string) => `${seconds}초`,
    outcome: {
      through: (statements: number) => `DB 문장 ${statements}개`,
      buffer: (statements: number, rows: number) => `DB 문장 ${statements}개, ${rows}행`,
      kill: (lost: number) => `응답한 쓰기 ${lost}개 유실`,
      stream: (lost: number) => `유실 ${lost}, 재시작 후 반영`,
    },
    thumb: { flushed: (rows: number) => `${rows}행씩 반영` },
  },
  en: {
    title: "Write-behind runs",
    header: {
      through: "Each write waits for the PostgreSQL commit",
      buffer: "In-memory queue, flushed every 500 ms",
      kill: "Same run, app killed with SIGKILL",
      stream: "Redis stream queue, app killed and restarted",
    } satisfies Record<SceneId, string>,
    lane: { app: "app", queue: "queue", pg: "PG" } satisfies Record<LaneId, string>,
    counter: (acked: number, rows: number) => `acked ${acked}, DB rows ${rows}`,
    killed: "SIGKILL",
    restarted: "restart",
    seconds: (seconds: string) => `${seconds} s`,
    outcome: {
      through: (statements: number) => `${statements} DB statements`,
      buffer: (statements: number, rows: number) => `${statements} DB statements, ${rows} rows`,
      kill: (lost: number) => `${lost} acknowledged writes lost`,
      stream: (lost: number) => `${lost} lost, flushed after restart`,
    },
    thumb: { flushed: (rows: number) => `${rows} rows per flush` },
  },
} as const satisfies Record<Locale, unknown>;
