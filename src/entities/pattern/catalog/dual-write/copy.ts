import type {
  Fault,
  Mode,
  Outcome,
  Writer,
  WriteOrder,
} from "@/entities/pattern/catalog/dual-write/simulation";
import type { Hop } from "@/entities/pattern/catalog/dual-write/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the dual-write stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "이중 쓰기 시뮬레이션",
    writer: (writer: Writer) => `요청 ${writer}`,
    db: "DB",
    index: "검색 인덱스",
    connector: "CDC 커넥터",
    /** Step names on the wires. */
    steps: {
      "A-db": "COMMIT",
      "B-db": "COMMIT",
      "A-index": "PUT",
      "B-index": "PUT",
      log: "로그 읽기",
      sink: "PUT",
    } satisfies Record<Hop, string>,
    rollback: "ROLLBACK",
    conflict: "409",
    never: "안 보냄",
    price: "price",
    version: (value: number | undefined) =>
      value === undefined ? "버전 없음" : `version ${value}`,
    outcome: "결과",
    down: (writer: Writer) => `요청 ${writer} 중단`,
    outcomes: {
      consistent: "일치",
      "stale-order": "순서 뒤바뀜",
      "missing-update": "갱신 누락",
      phantom: "유령 값",
    } satisfies Record<Outcome, string>,
    /** Tooltip on the outcome. */
    outcomeTip: {
      consistent: "DB와 인덱스가 같은 가격으로 끝났습니다.",
      "stale-order":
        "두 쓰기는 모두 도착했지만 인덱스에 다른 순서로 도착했습니다. 늦게 온 옛 가격이 남습니다.",
      "missing-update":
        "DB는 커밋했지만 인덱스 쓰기는 나가지 않았습니다. 다시 보낼 기록이 없습니다.",
      phantom: "인덱스에 DB가 커밋한 적 없는 가격이 남았습니다.",
    } satisfies Record<Outcome, string>,
    modeTitle: "인덱스 반영",
    modeTip:
      "이중 쓰기는 요청이 DB와 인덱스에 따로 씁니다. 버전을 붙이면 늦게 온 옛 쓰기를 인덱스가 409로 거절합니다. CDC는 요청이 DB에만 쓰고 커넥터가 커밋 로그를 인덱스로 옮깁니다.",
    mode: "방식",
    modes: {
      "dual-write": "이중 쓰기",
      versioned: "버전 붙인 이중 쓰기",
      cdc: "CDC",
    } satisfies Record<Mode, string>,
    orderTitle: "쓰기 순서",
    orderTip:
      "각 요청이 두 저장소 중 어디에 먼저 쓰는지입니다. 버전과 CDC는 항상 커밋이 먼저입니다.",
    orders: {
      "db-first": "DB 먼저",
      "index-first": "인덱스 먼저",
    } satisfies Record<WriteOrder, string>,
    faultTitle: "장애",
    faultTip:
      "점 색은 그 장애에서 두 저장소가 어떻게 끝나는지입니다. 빨강이면 어긋난 채로 남습니다.",
    faults: {
      none: "없음",
      reorder: "순서 뒤바뀜",
      "b-crash": "B 중단",
      "b-rollback": "B 롤백",
    } satisfies Record<Fault, string>,
    /** What the fault does, under the fault control. */
    faultDetail: {
      none: "",
      reorder: "A의 두 번째 쓰기가 B보다 늦게 도착",
      "b-crash": "B가 첫 쓰기 직후 죽음",
      "b-rollback": "B의 COMMIT 실패",
    } satisfies Record<Fault, string>,
    cdcReorder: "싱크가 A의 레코드를 다시 보냄",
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
    steps: {
      "A-db": "COMMIT",
      "B-db": "COMMIT",
      "A-index": "PUT",
      "B-index": "PUT",
      log: "read log",
      sink: "PUT",
    } satisfies Record<Hop, string>,
    rollback: "ROLLBACK",
    conflict: "409",
    never: "never sent",
    price: "price",
    version: (value: number | undefined) =>
      value === undefined ? "no version" : `version ${value}`,
    outcome: "Outcome",
    down: (writer: Writer) => `Request ${writer} down`,
    outcomes: {
      consistent: "Consistent",
      "stale-order": "Stale order",
      "missing-update": "Missing update",
      phantom: "Phantom value",
    } satisfies Record<Outcome, string>,
    outcomeTip: {
      consistent: "The DB and the index ended with the same price.",
      "stale-order":
        "Both writes arrived, but in the other order at the index. The late, older price stays.",
      "missing-update":
        "The DB committed but the index write never left. Nothing records that it is owed.",
      phantom: "The index holds a price the DB never committed.",
    } satisfies Record<Outcome, string>,
    modeTitle: "Index feed",
    modeTip:
      "In a dual write each request writes to the DB and the index separately. With versions the index rejects a late, older write with 409. With CDC requests write only to the DB and a connector carries the commit log to the index.",
    mode: "Mode",
    modes: {
      "dual-write": "Dual write",
      versioned: "Versioned dual write",
      cdc: "CDC",
    } satisfies Record<Mode, string>,
    orderTitle: "Write order",
    orderTip:
      "Which store each request writes first. Versioned writes and CDC always commit first.",
    orders: {
      "db-first": "DB first",
      "index-first": "Index first",
    } satisfies Record<WriteOrder, string>,
    faultTitle: "Fault",
    faultTip: "Each dot shows how the two stores end under that fault. Red means they stay apart.",
    faults: {
      none: "None",
      reorder: "Reorder",
      "b-crash": "B crashes",
      "b-rollback": "B rolls back",
    } satisfies Record<Fault, string>,
    faultDetail: {
      none: "",
      reorder: "A's second write lands after B's",
      "b-crash": "B dies right after its first write",
      "b-rollback": "B's COMMIT fails",
    } satisfies Record<Fault, string>,
    cdcReorder: "The sink resends A's record",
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
