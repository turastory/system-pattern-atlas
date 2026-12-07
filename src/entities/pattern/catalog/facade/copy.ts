import type { Locale } from "@/shared/i18n/locale";

/** Words on the facade scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "주문 클라이언트가 하위 시스템을 직접 부를 때와 퍼사드를 거칠 때",
    thumbTitle:
      "배송 API가 바뀌자 직접 부르는 쪽은 클라이언트 4개가, 퍼사드를 둔 쪽은 퍼사드만 바뀌는 모습",
    clients: "주문 클라이언트",
    subsystems: "하위 시스템",
    facade: "orders.Facade",
    shippingChanged: "shipping API 변경",
    directSummary: (imports: number, calls: number, lines: number) =>
      `import ${imports}개, 호출 ${calls}곳, 코드 ${lines}줄`,
    code: "코드",
    test: "테스트",
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    changeSummary: (files: number, added: number, removed: number) =>
      `클라이언트 쪽 파일 ${files}개, +${added} -${removed}줄`,
    facadeSummary: (clients: number, facade: number, added: number, removed: number) =>
      `클라이언트 ${clients}개, 퍼사드 파일 ${facade}개, +${added} -${removed}줄`,
    lines: (before: number, after: number) => `클라이언트 코드 ${before}줄에서 ${after}줄`,
    preview: "pricepreview",
    pricing: "pricing",
    depguard: "golangci-lint depguard",
    flagged: (issues: number, files: number) => `import ${issues}건, 파일 ${files}개`,
    directRow: "직접 부르기",
    facadeRow: "퍼사드",
    bypassSummary: (direct: number, facade: number) =>
      `depguard: 직접 ${direct}건, 퍼사드 ${facade}건`,
    methods: (n: number) => `메서드 ${n}개`,
    deps: "pricepreview가 의존하는 패키지",
    grownSummary: (before: number, after: number) => `pricepreview 의존 ${before}개에서 ${after}개`,
  },
  en: {
    title: "Order clients calling the subsystems themselves, and through a facade",
    thumbTitle:
      "When the shipping API changes, four clients change on the direct side and only the facade on the other",
    clients: "order clients",
    subsystems: "subsystems",
    facade: "orders.Facade",
    shippingChanged: "shipping API changed",
    directSummary: (imports: number, calls: number, lines: number) =>
      `${imports} imports, ${calls} calls, ${lines} code lines`,
    code: "code",
    test: "test",
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    changeSummary: (files: number, added: number, removed: number) =>
      `${files} client-side files, +${added} -${removed} lines`,
    facadeSummary: (clients: number, facade: number, added: number, removed: number) =>
      `${clients} client files, ${facade} facade files, +${added} -${removed}`,
    lines: (before: number, after: number) => `client code ${before} lines to ${after}`,
    preview: "pricepreview",
    pricing: "pricing",
    depguard: "golangci-lint depguard",
    flagged: (issues: number, files: number) => `${issues} imports, ${files} files`,
    directRow: "direct calls",
    facadeRow: "facade",
    bypassSummary: (direct: number, facade: number) =>
      `depguard: direct ${direct}, facade ${facade}`,
    methods: (n: number) => `${n} methods`,
    deps: "packages pricepreview depends on",
    grownSummary: (before: number, after: number) => `pricepreview deps ${before} to ${after}`,
  },
} as const satisfies Record<Locale, unknown>;
