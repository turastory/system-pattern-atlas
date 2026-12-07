import type { Locale } from "@/shared/i18n/locale";

/** Words on the law-of-demeter scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "클라이언트 다섯 곳이 주문에서 고객 주소를 읽는 두 방식",
    thumbTitle:
      "주소가 둘로 나뉘자 체인으로 읽는 쪽은 클라이언트 5개가, 주문에만 묻는 쪽은 Customer만 바뀌는 모습",
    clients: "클라이언트",
    chains: "체인",
    order: "Order",
    customer: "Customer",
    address: "Address",
    shipping: "shipping",
    billing: "billing",
    split: "주소를 둘로 나눔",
    askSummary: (chains: number, chains3: number, files: number) =>
      `체인 ${chains}개(3단 ${chains3}개), 파일 ${files}개`,
    splitSummary: (errors: number, files: number) =>
      `컴파일 오류 ${errors}건, 클라이언트 파일 ${files}개`,
    tellSummary: (files: number, errors: number) =>
      `클라이언트 코드 파일 ${files}개, 오류 ${errors}건`,
    changed: "customer.go만 고침",
    askPanel: "체인으로 읽을 때",
    tellPanel: "주문에만 물을 때",
    methods: (type: string, n: number) => `${type} 메서드 ${n}개`,
    wideSummary: (forwarders: number, before: number, after: number) =>
      `전달 메서드 ${forwarders}개, order 패키지 ${before}줄에서 ${after}줄`,
    rule: "demeter.eslint.ts",
    rows: {
      ask: "체인 13개",
      example: "페이지 예시",
      builder: "빌더, 배열",
      getters: "속성 체인",
    },
    reports: (n: number) => `${n}건`,
    missed: "못 잡음",
    lintSummary: "문법만 봅니다: 빌더는 잡고 속성 체인은 놓침",
  },
  en: {
    title: "Two ways five clients read a customer's address from an order",
    thumbTitle:
      "When the address splits, five clients change on the chain side and only Customer on the other",
    clients: "clients",
    chains: "chains",
    order: "Order",
    customer: "Customer",
    address: "Address",
    shipping: "shipping",
    billing: "billing",
    split: "address split in two",
    askSummary: (chains: number, chains3: number, files: number) =>
      `${chains} chains (${chains3} of 3 calls), ${files} files`,
    splitSummary: (errors: number, files: number) =>
      `${errors} compile errors in ${files} client files`,
    tellSummary: (files: number, errors: number) => `${files} client code files, ${errors} errors`,
    changed: "only customer.go changed",
    askPanel: "reading through chains",
    tellPanel: "asking the order only",
    methods: (type: string, n: number) => `${type}: ${n} methods`,
    wideSummary: (forwarders: number, before: number, after: number) =>
      `${forwarders} forwarding methods, order package ${before} to ${after} lines`,
    rule: "demeter.eslint.ts",
    rows: {
      ask: "13 chains",
      example: "page example",
      builder: "builder, arrays",
      getters: "property chain",
    },
    reports: (n: number) => `${n}`,
    missed: "missed",
    lintSummary: "Reads syntax: flags builders, misses properties",
  },
} as const satisfies Record<Locale, unknown>;
