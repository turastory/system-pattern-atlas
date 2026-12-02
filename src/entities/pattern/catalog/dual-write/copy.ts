import type { Outcome, Writer } from "@/entities/pattern/catalog/dual-write/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the dual-write stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "이중 쓰기 시뮬레이션",
    writer: (writer: Writer) => `요청 ${writer}`,
    db: "DB",
    index: "검색 인덱스",
    connector: "CDC 커넥터",
    rollback: "ROLLBACK",
    price: "price",
    version: (value: number | undefined) =>
      value === undefined ? "버전 없음" : `version ${value}`,
    down: (writer: Writer) => `요청 ${writer} 중단`,
    outcomes: {
      consistent: "일치",
      "stale-order": "순서 뒤바뀜",
      "missing-update": "갱신 누락",
      phantom: "유령 값",
    } satisfies Record<Outcome, string>,
    /** Captions of the story scenes: what the request in flight does. */
    scene: {
      sink: "싱크",
      put: (price: number, version: number | undefined) =>
        version === undefined ? `PUT ${price}` : `PUT ${price} v${version}`,
      rejected: "409 거절",
      readLog: (price: number) => `로그 읽기 ${price}`,
      resend: "재전송",
    },
  },
  en: {
    title: "Dual write simulation",
    writer: (writer: Writer) => `Request ${writer}`,
    db: "DB",
    index: "Search index",
    connector: "CDC connector",
    rollback: "ROLLBACK",
    price: "price",
    version: (value: number | undefined) =>
      value === undefined ? "no version" : `version ${value}`,
    down: (writer: Writer) => `Request ${writer} down`,
    outcomes: {
      consistent: "Consistent",
      "stale-order": "Stale order",
      "missing-update": "Missing update",
      phantom: "Phantom value",
    } satisfies Record<Outcome, string>,
    scene: {
      sink: "Sink",
      put: (price: number, version: number | undefined) =>
        version === undefined ? `PUT ${price}` : `PUT ${price} v${version}`,
      rejected: "409 rejected",
      readLog: (price: number) => `read log ${price}`,
      resend: "resend",
    },
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
