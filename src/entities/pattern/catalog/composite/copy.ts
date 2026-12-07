import type { Locale } from "@/shared/i18n/locale";

/** Words on the composite scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "상품과 묶음 상품으로 된 장바구니 트리와 그 위의 연산 네 개",
    thumbTitle:
      "장바구니에 기프트 카드가 들어오자 타입 분기 연산 네 개 중 세 개는 틀린 값을 내고, 컴포지트의 연산은 모두 맞는 모습",
    tree: "장바구니 트리",
    ops: "연산",
    leafValue: (won: number) => `${won.toLocaleString("en-US")}`,
    bundleValue: (off: number) => (off > 0 ? `-${off}%` : "묶음"),
    switchSummary: (switches: number, cases: number) => `타입 분기 ${switches}곳, case ${cases}개`,
    got: (got: number, want: number) =>
      got === want
        ? `${got.toLocaleString("en-US")}`
        : `${got.toLocaleString("en-US")} (기대 ${want.toLocaleString("en-US")})`,
    kindSummary: (wrong: number, total: number) => `틀린 결과 ${wrong}/${total}, 컴파일 오류 0개`,
    lintLine: (issues: number) => `gochecksumtype: ${issues}건`,
    unchanged: "그대로",
    newType: "새 타입",
    compSummary: (changed: number, methods: number) =>
      `바뀐 기존 코드 ${changed}곳, 새 타입 1개(메서드 ${methods}개)`,
    missingLine: (method: string) => `${method}이 없으면: 컴파일 오류 1개`,
    switchCol: "타입 분기",
    compCol: "컴포지트",
    newFunc: "새 함수",
    edited: "수정",
    opSummary: (fnAdded: number, typesEdited: number) =>
      `분기: 새 함수 ${fnAdded}개 / 컴포지트: 타입 ${typesEdited}개 수정`,
    transparent: "투명성: Item에 add()",
    safe: "안전성: Bundle에만 add()",
    call: "lamp.add(mat)",
    tscOk: "tsc 오류 0개",
    tscError: (code: string) => `tsc ${code}`,
    threw: "실행 중 Error",
    stopped: "컴파일에서 멈춤",
    safetySummary: "같은 실수, 다른 시점에 드러남",
    nodeDepth: "Node 재귀 price()",
    nodeStack: "Node 명시적 스택",
    depthLabel: (depth: number) => `깊이 ${depth.toLocaleString("en-US")}`,
    failAt: (depth: number) => `RangeError, 깊이 ${depth.toLocaleString("en-US")}`,
    goTitle: "Go, 노드당 ns",
    recursive: "재귀",
    iterative: "스택",
    depthShort: (depth: number) => (depth >= 1000 ? `${depth / 1000}k` : `${depth}`),
    deepSummary: (depth: number) => `Node 재귀는 깊이 ${depth.toLocaleString("en-US")}에서 멈춤`,
  },
  en: {
    title: "A cart tree of products and bundles, and four operations over it",
    thumbTitle:
      "A gift card joins the cart: three of the four type-switch operations give wrong results, and every composite operation stays right",
    tree: "cart tree",
    ops: "operations",
    leafValue: (won: number) => `${won.toLocaleString("en-US")}`,
    bundleValue: (off: number) => (off > 0 ? `-${off}%` : "bundle"),
    switchSummary: (switches: number, cases: number) => `${switches} type switches, ${cases} cases`,
    got: (got: number, want: number) =>
      got === want
        ? `${got.toLocaleString("en-US")}`
        : `${got.toLocaleString("en-US")} (want ${want.toLocaleString("en-US")})`,
    kindSummary: (wrong: number, total: number) => `${wrong} of ${total} wrong, 0 compile errors`,
    lintLine: (issues: number) => `gochecksumtype: ${issues} issues`,
    unchanged: "unchanged",
    newType: "new type",
    compSummary: (changed: number, methods: number) =>
      `${changed} existing declarations changed; 1 new type, ${methods} methods`,
    missingLine: (method: string) => `without ${method}: 1 compile error`,
    switchCol: "type switch",
    compCol: "composite",
    newFunc: "new func",
    edited: "edited",
    opSummary: (fnAdded: number, typesEdited: number) =>
      `switch: ${fnAdded} new func / composite: ${typesEdited} types edited`,
    transparent: "transparency: add() on Item",
    safe: "safety: add() on Bundle only",
    call: "lamp.add(mat)",
    tscOk: "tsc: 0 errors",
    tscError: (code: string) => `tsc ${code}`,
    threw: "Error at run time",
    stopped: "stopped at compile time",
    safetySummary: "same mistake, caught at different times",
    nodeDepth: "Node recursive price()",
    nodeStack: "Node explicit stack",
    depthLabel: (depth: number) => `depth ${depth.toLocaleString("en-US")}`,
    failAt: (depth: number) => `RangeError at ${depth.toLocaleString("en-US")}`,
    goTitle: "Go, ns per node",
    recursive: "recursive",
    iterative: "stack",
    depthShort: (depth: number) => (depth >= 1000 ? `${depth / 1000}k` : `${depth}`),
    deepSummary: (depth: number) =>
      `Node recursion stops at depth ${depth.toLocaleString("en-US")}`,
  },
} as const satisfies Record<Locale, unknown>;
