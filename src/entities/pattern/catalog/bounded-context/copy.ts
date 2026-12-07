import type { Locale } from "@/shared/i18n/locale";

/** Words on the bounded-context scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "청구와 배송이 고객 모델을 함께 쓸 때와 문맥마다 따로 둘 때의 컴파일 오류",
    thumbTitle:
      "배송 팀의 같은 변경이 공유 모델에서는 청구 파일까지, 문맥별 모델에서는 배송 파일만 깨뜨리는 모습",
    billing: "청구",
    shipping: "배송",
    boundary: "번역",
    customer: "Customer (공유)",
    used: (billing: number, shipping: number, both: number) =>
      `청구 ${billing}개, 배송 ${shipping}개, 함께 ${both}개`,
    unused: "아무도 안 씀",
    change: {
      addresses: "address: Address  ->  addresses: Address[]",
      deliveryAddresses: "deliveryAddress  ->  deliveryAddresses[]",
      rename: "fullName  ->  displayName",
      renameShared: "name  ->  displayName",
    },
    errors: (n: number) => String(n),
    summary: (errors: number, files: number, billing: number) =>
      `오류 ${errors}개, 파일 ${files}개, 청구 쪽 ${billing}개`,
    renameSummary: (shared: number, contexts: number) =>
      `공유 모델 오류 ${shared}개 / 문맥별 모델 오류 ${contexts}개, 모두 번역`,
    word: { address: "주소", name: "고객 이름" },
    meaning: {
      billingAddress: "청구지 1곳",
      deliveryAddresses: "배송지 여러 곳",
      legalName: "계약상 이름",
      name: "받는 사람",
    },
    event: "CustomerRegistered",
  },
  en: {
    title:
      "Compiler errors when billing and shipping share one customer model and when each context has its own",
    thumbTitle:
      "The same shipping change breaks billing's files too with a shared model, and only shipping's with a model per context",
    billing: "billing",
    shipping: "shipping",
    boundary: "translate",
    customer: "Customer (shared)",
    used: (billing: number, shipping: number, both: number) =>
      `billing ${billing}, shipping ${shipping}, both ${both}`,
    unused: "unused",
    change: {
      addresses: "address: Address  ->  addresses: Address[]",
      deliveryAddresses: "deliveryAddress  ->  deliveryAddresses[]",
      rename: "fullName  ->  displayName",
      renameShared: "name  ->  displayName",
    },
    errors: (n: number) => String(n),
    summary: (errors: number, files: number, billing: number) =>
      `${errors} errors in ${files} files, ${billing} in billing`,
    renameSummary: (shared: number, contexts: number) =>
      `shared model ${shared} errors / per context ${contexts}, all in translators`,
    word: { address: "address", name: "customer name" },
    meaning: {
      billingAddress: "one billing address",
      deliveryAddresses: "many delivery addresses",
      legalName: "legal name",
      name: "who receives",
    },
    event: "CustomerRegistered",
  },
} as const satisfies Record<Locale, unknown>;
