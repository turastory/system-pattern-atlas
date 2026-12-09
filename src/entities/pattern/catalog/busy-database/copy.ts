import type { SceneId } from "@/entities/pattern/catalog/busy-database/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the busy-database scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "바쁜 데이터베이스 실행 기록과 시뮬레이션",
    header: {
      format: "요청 하나의 DB 엔진 시간(로컬 실행)",
      queue: "연결 하나, SQL에서 포맷(시뮬레이션)",
      move: "연결 하나, 동시 요청 50(시뮬레이션)",
      fetch: "같은 문서, DB가 돌려준 행과 바이트(로컬 실행)",
      detect: "DB 시간과 DB가 보낸 데이터(로컬 실행, 로그 눈금)",
    } satisfies Record<SceneId, string>,
    way: {
      inDatabase: "SQL에서 포맷",
      inApplication: "행만 받아 앱에서 포맷",
      fetchAll: "전부 받아 앱에서 정렬",
    },
    findJoin: "찾기와 조인",
    formatting: "포맷과 JSON(차이)",
    ms: (value: string) => `${value}ms`,
    clients: (n: number) => `동시 요청 ${n}`,
    response: (ms: string) => `응답 ${ms}ms`,
    cap: (rate: string) => `상한 초당 ${rate}건`,
    dbApp: (db: string, app: string) => `DB ${db}ms, 앱 ${app}ms`,
    perSec: (rate: string) => `초당 ${rate}건`,
    rowsBytes: (rows: string, bytes: string) => `${rows}행, ${bytes}B`,
    axisBytes: "DB가 보낸 바이트",
    axisMs: "DB 엔진 시간",
    thumb: { done: (n: number) => `${n}건` },
  },
  en: {
    title: "Busy database runs and simulation",
    header: {
      format: "Engine time of one request (local run)",
      queue: "One connection, formatted in SQL (simulation)",
      move: "One connection, 50 concurrent requests (simulation)",
      fetch: "Same document, rows and bytes returned (local run)",
      detect: "Database time and data sent (local run, log scales)",
    } satisfies Record<SceneId, string>,
    way: {
      inDatabase: "formatted in SQL",
      inApplication: "rows, formatted in the app",
      fetchAll: "everything, sorted in the app",
    },
    findJoin: "find and join",
    formatting: "format and JSON (difference)",
    ms: (value: string) => `${value} ms`,
    clients: (n: number) => `${n} concurrent`,
    response: (ms: string) => `response ${ms} ms`,
    cap: (rate: string) => `cap ${rate} req/s`,
    dbApp: (db: string, app: string) => `DB ${db} ms, app ${app} ms`,
    perSec: (rate: string) => `${rate} req/s`,
    rowsBytes: (rows: string, bytes: string) => `${rows} rows, ${bytes} B`,
    axisBytes: "bytes the database sent",
    axisMs: "engine time",
    thumb: { done: (n: number) => `${n} req` },
  },
} as const satisfies Record<Locale, unknown>;
