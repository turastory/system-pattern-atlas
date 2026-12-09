import type { SceneId } from "@/entities/pattern/catalog/extraneous-fetching/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the extraneous-fetching scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "불필요한 데이터 조회 실행 기록",
    header: {
      filter: "한 분류의 상품 이름, 전부 가져와 거르기(로컬 실행)",
      aggregate: "주문 합계, 전부 가져와 더하기(로컬 실행)",
      fix: "같은 답, DB가 돌려준 바이트(로컬 실행)",
      covering: "같은 100행, 고른 열과 실행 계획(로컬 실행)",
      summary: "가져와 거르기 / DB에 묻기(로컬 실행)",
    } satisfies Record<SceneId, string>,
    cell: (rows: string) => `한 칸 = ${rows}행`,
    returned: (rows: string, bytes: string) => `DB가 돌려준 것: ${rows}행, ${bytes}B`,
    response: (bytes: string) => `응답 JSON: ${bytes}B`,
    ms: (value: string) => `${value}ms`,
    bytesMs: (bytes: string, ms: string) => `${bytes}B, ${ms}ms`,
    thumb: { all: "SELECT *", needed: "SELECT id, name", rows: (n: string) => `${n}행` },
    fixRow: {
      namesOnClient: "이름, 전부 가져와 거르기",
      namesInDb: "이름, WHERE와 열 목록",
      totalOnClient: "합계, 전부 가져와 더하기",
      totalInDb: "합계, SUM",
    },
    coveringRow: {
      all: "SELECT * WHERE category = ?",
      needed: "SELECT id, name WHERE category = ?",
    },
    summaryRow: {
      filter: "WHERE 대신 앱에서 거르기",
      columns: "필요 없는 열까지",
      sum: "SUM 대신 앱에서 더하기",
    },
    ratio: (bytes: string, time: string) => `바이트 ${bytes}배, 시간 ${time}배`,
  },
  en: {
    title: "Extraneous fetching runs",
    header: {
      filter: "Category names, fetch all and filter (local run)",
      aggregate: "Order total, fetch every row and add (local run)",
      fix: "Same answers, bytes the database returned (local run)",
      covering: "Same 100 rows, columns chosen and plan (local run)",
      summary: "Fetch and filter over ask the database (local run)",
    } satisfies Record<SceneId, string>,
    cell: (rows: string) => `1 cell = ${rows} rows`,
    returned: (rows: string, bytes: string) => `database returned ${rows} rows, ${bytes} B`,
    response: (bytes: string) => `JSON response ${bytes} B`,
    ms: (value: string) => `${value} ms`,
    bytesMs: (bytes: string, ms: string) => `${bytes} B, ${ms} ms`,
    thumb: { all: "SELECT *", needed: "SELECT id, name", rows: (n: string) => `${n} rows` },
    fixRow: {
      namesOnClient: "names, fetch all and filter",
      namesInDb: "names, WHERE and columns",
      totalOnClient: "total, fetch all and add",
      totalInDb: "total, SUM",
    },
    coveringRow: {
      all: "SELECT * WHERE category = ?",
      needed: "SELECT id, name WHERE category = ?",
    },
    summaryRow: {
      filter: "filter in the app, not WHERE",
      columns: "unneeded columns too",
      sum: "add in the app, not SUM",
    },
    ratio: (bytes: string, time: string) => `bytes ${bytes}x, time ${time}x`,
  },
} as const satisfies Record<Locale, unknown>;
