import type {
  CaseId,
  SuiteName,
} from "@/entities/pattern/catalog/hexagonal-architecture/recordedRuns";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the hexagonal-architecture scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "주문 유스케이스 기록: 직접 호출과 포트와 어댑터",
    thumbTitle: "같은 주문 규칙에 테스트, HTTP, CLI가 들어오고 저장소 어댑터가 바뀌는 육각형",
    cases: {
      placed: "주문 성공",
      quantity: "수량 0 거절",
      sku: "없는 상품 거절",
      stock: "재고 초과 거절",
      declined: "결제 거절",
      total: "금액 계산",
    } satisfies Record<CaseId, string>,
    suites: {
      directNoInfra: ["직접 호출", "인프라 없음"],
      directDbOnly: ["직접 호출", "DB만"],
      direct: ["직접 호출", "DB와 결제"],
      hexUnit: ["포트", "메모리"],
      hexIntegration: ["포트", "SQLite와 HTTP"],
    } satisfies Record<SuiteName, readonly [string, string]>,
    failCode: { sqlite_error: "SQL", conn_refused: "연결" },
    passed: (n: number) => `${n}/6`,
    ms: (ms: number) => `${ms} ms`,
    core: "주문 규칙",
    coreSub: "placeOrder",
    adapters: {
      test: "테스트",
      http: "HTTP",
      cli: "CLI",
      memory: "메모리",
      fake: "가짜 결제",
      sqlite: "SQLite",
      file: "JSON 파일",
      payments: "결제 API",
    },
    ports: { store: "OrderStore", payments: "Payments" },
    hexOutcome: {
      test: (ms: number) => `인프라 없이 6/6 통과, 중앙값 ${ms} ms`,
      drivers: "HTTP 201, CLI placed: 같은 유스케이스",
    },
    driverResult: { http: "201 placed, 900", cli: "placed, 900" },
    swap: {
      title: "SQLite를 JSON 파일로 바꿀 때 바뀐 줄",
      rows: {
        direct: "직접 호출: 규칙 파일",
        core: "포트: core/order.ts",
        main: "포트: main.ts",
        adapter: "포트: 새 fileStore.ts",
      },
      outcome: "교체 뒤 세 스위트 모두 6/6",
    },
    size: {
      title: "같은 주문 흐름의 크기",
      rows: { direct: "직접 호출", hex: "포트와 어댑터", core: "그중 코어" },
      files: (n: number) => `파일 ${n}개`,
      lines: (n: number) => `${n}줄`,
      outcome: (direct: number, hex: number) =>
        `통합 스위트 중앙값: 직접 ${direct} ms, 어댑터 ${hex} ms`,
    },
  },
  en: {
    title: "Order use case runs: direct calls versus ports and adapters",
    thumbTitle:
      "A hexagon around the same order rules, driven by a test, HTTP and a CLI while its storage adapter changes",
    cases: {
      placed: "places order",
      quantity: "quantity 0",
      sku: "unknown sku",
      stock: "past stock",
      declined: "declined",
      total: "total",
    } satisfies Record<CaseId, string>,
    suites: {
      directNoInfra: ["direct", "no infra"],
      directDbOnly: ["direct", "DB only"],
      direct: ["direct", "DB + payments"],
      hexUnit: ["ports", "in memory"],
      hexIntegration: ["ports", "SQLite + HTTP"],
    } satisfies Record<SuiteName, readonly [string, string]>,
    failCode: { sqlite_error: "SQL", conn_refused: "CONN" },
    passed: (n: number) => `${n}/6`,
    ms: (ms: number) => `${ms} ms`,
    core: "order rules",
    coreSub: "placeOrder",
    adapters: {
      test: "test",
      http: "HTTP",
      cli: "CLI",
      memory: "memory",
      fake: "fake pay",
      sqlite: "SQLite",
      file: "JSON file",
      payments: "pay API",
    },
    ports: { store: "OrderStore", payments: "Payments" },
    hexOutcome: {
      test: (ms: number) => `6/6 with no infrastructure, median ${ms} ms`,
      drivers: "HTTP 201, CLI placed: one use case",
    },
    driverResult: { http: "201 placed, 900", cli: "placed, 900" },
    swap: {
      title: "Lines changed moving SQLite to a JSON file",
      rows: {
        direct: "direct: rules file",
        core: "ports: core/order.ts",
        main: "ports: main.ts",
        adapter: "ports: new fileStore.ts",
      },
      outcome: "all three suites 6/6 after the swap",
    },
    size: {
      title: "Size of the same order flow",
      rows: { direct: "direct calls", hex: "ports and adapters", core: "of which core" },
      files: (n: number) => (n === 1 ? "1 file" : `${n} files`),
      lines: (n: number) => `${n} lines`,
      outcome: (direct: number, hex: number) =>
        `integration suite median: direct ${direct} ms, adapters ${hex} ms`,
    },
  },
} as const satisfies Record<Locale, unknown>;
