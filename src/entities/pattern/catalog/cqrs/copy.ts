import type { Caption, Outcome, SceneId } from "@/entities/pattern/catalog/cqrs/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the CQRS scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "CQRS 시뮬레이션",
    setup: {
      join: "한 모델: 쓰기 테이블을 조인해 조회",
      inline: "읽기 행을 명령 트랜잭션 안에서 갱신",
      async: "프로젝터가 이벤트를 따로 적용",
      wait: "명령이 돌려준 위치까지 기다린 뒤 조회",
      rebuild: "읽기 모델을 비우고 3개씩 재생",
    } satisfies Record<SceneId, string>,
    start: {
      join: "고객 7의 주문 목록 조회",
      inline: "주문 3건, 읽기 모델도 3행",
      async: "주문 3건, 읽기 모델도 3행",
      wait: "주문 3건, 읽기 모델도 3행",
      rebuild: "이벤트 8개, 읽기 모델 8행",
    } satisfies Record<SceneId, string>,
    client: "클라이언트",
    writeSide: "쓰기 모델",
    readSide: "읽기 모델",
    projector: "프로젝터",
    orders: (n: number) => `주문 ${n}`,
    rows: (n: number) => `행 ${n}`,
    log: "order_events",
    checkpoint: (n: number) => `checkpoint ${n}`,
    touched: (n: number) => `읽은 행 ${n}`,
    table: {
      orders: "orders",
      order_lines: "order_lines",
      products: "products",
    },
    seen: (n: number, fresh: boolean) => (fresh ? `${n}건 보임` : `${n}건만 보임`),
    waiting: "대기",
    caption: (c: Caption): string => {
      switch (c.kind) {
        case "start":
          return "";
        case "join":
          return c.table === "orders"
            ? `orders에서 고객의 주문 ${c.rows}행`
            : `${c.table} ${c.rows}행 조인`;
        case "group":
          return `주문별로 묶어 ${c.rows}행 반환`;
        case "command":
          return c.inline
            ? `주문, 이벤트 ${c.position}, 읽기 행까지 한 트랜잭션에 기록`
            : `주문과 이벤트 ${c.position}, 한 트랜잭션에 기록`;
        case "query":
          return c.visible ? "조회: 새 주문이 보임" : "조회: 새 주문이 아직 없음";
        case "wait":
          return `조회가 위치 ${c.position}까지 기다림, 지금 ${c.checkpoint}`;
        case "project":
          return `프로젝터가 이벤트 ${c.applied}개 적용, checkpoint ${c.checkpoint}`;
        case "reset":
          return "읽기 테이블을 비우고 checkpoint 0";
      }
    },
    outcome: {
      "three-tables": "테이블 3개를 읽어 3행",
      fresh: "쓰자마자 보임",
      "stale-then-fresh": "한 번은 놓치고 다음에 보임",
      waited: "기다린 뒤 바로 보임",
      rebuilt: "같은 8행을 다시 만듦",
    } satisfies Record<Outcome, string>,
  },
  en: {
    title: "CQRS simulation",
    setup: {
      join: "one model: joins over the write tables",
      inline: "read row updated inside the command",
      async: "a projector applies events separately",
      wait: "query waits for the command's position",
      rebuild: "read model emptied, replayed 3 at a time",
    } satisfies Record<SceneId, string>,
    start: {
      join: "customer 7's order list",
      inline: "3 orders, 3 read rows",
      async: "3 orders, 3 read rows",
      wait: "3 orders, 3 read rows",
      rebuild: "8 events, 8 read rows",
    } satisfies Record<SceneId, string>,
    client: "client",
    writeSide: "write model",
    readSide: "read model",
    projector: "projector",
    orders: (n: number) => `${n} orders`,
    rows: (n: number) => `${n} rows`,
    log: "order_events",
    checkpoint: (n: number) => `checkpoint ${n}`,
    touched: (n: number) => `rows read ${n}`,
    table: {
      orders: "orders",
      order_lines: "order_lines",
      products: "products",
    },
    seen: (n: number, fresh: boolean) => (fresh ? `${n} seen` : `only ${n}`),
    waiting: "waiting",
    caption: (c: Caption): string => {
      switch (c.kind) {
        case "start":
          return "";
        case "join":
          return c.table === "orders"
            ? `${c.rows} order rows for the customer`
            : `join ${c.rows} ${c.table} rows`;
        case "group":
          return `group by order, return ${c.rows} rows`;
        case "command":
          return c.inline
            ? `order, event ${c.position} and read row in one transaction`
            : `order and event ${c.position} in one transaction`;
        case "query":
          return c.visible ? "query: the new order is there" : "query: no new order yet";
        case "wait":
          return `query waits for position ${c.position}, now ${c.checkpoint}`;
        case "project":
          return `projector applies ${c.applied} event(s), checkpoint ${c.checkpoint}`;
        case "reset":
          return "read tables emptied, checkpoint 0";
      }
    },
    outcome: {
      "three-tables": "3 tables read for 3 rows",
      fresh: "visible right after the write",
      "stale-then-fresh": "missed once, then seen",
      waited: "seen right after the wait",
      rebuilt: "the same 8 rows rebuilt",
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;
