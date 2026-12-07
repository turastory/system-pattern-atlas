import type { Locale } from "@/shared/i18n/locale";

/** Words on the anti-corruption-layer scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "레거시 주문 API를 서비스 코드가 직접 읽을 때와 번역 계층을 거칠 때",
    thumbTitle:
      "레거시 API가 상태 필드 이름을 바꾸자 직접 읽는 서비스는 파일 4개가, 번역 계층을 둔 서비스는 계층만 깨지는 모습",
    legacy: "Legacy Order API",
    layer: "번역 계층",
    direct: "직접 읽기",
    reads: (n: number) => `읽기 ${n}`,
    count: (n: number) => String(n),
    readSummary: (reads: number, files: number) => `레거시 필드 읽기 ${reads}곳, 파일 ${files}개`,
    change: { statusRename: "ORD_ST  ->  ORD_STAT", amountString: "AMT: number  ->  string" },
    summary: (errors: number, files: number, domain: number) =>
      `오류 ${errors}개, 파일 ${files}개, 서비스 코드 ${domain}개`,
    wrong: (n: number, of: number) =>
      `${n.toLocaleString("en-US")} / ${of.toLocaleString("en-US")}`,
    fixCaption: "Math.floor  ->  Math.round",
    testRow: (amount: number, got: number) => `${amount}  ->  ${got}`,
    fixSummary: (direct: number, acl: number) => `고친 곳: 직접 ${direct}곳 / 계층 ${acl}곳`,
    eslint: "ESLint no-restricted-imports",
    exempt: "허용",
    eslintSummary: (direct: number, acl: number) => `걸린 파일: 직접 ${direct}개 / 계층 ${acl}개`,
  },
  en: {
    title: "Service code reading a legacy order API directly, and through a translation layer",
    thumbTitle:
      "The legacy API renames its status field: four files break in the service that reads it directly, only the layer in the service behind one",
    legacy: "Legacy Order API",
    layer: "translation layer",
    direct: "read directly",
    reads: (n: number) => `reads ${n}`,
    count: (n: number) => String(n),
    readSummary: (reads: number, files: number) => `${reads} legacy field reads in ${files} files`,
    change: { statusRename: "ORD_ST  ->  ORD_STAT", amountString: "AMT: number  ->  string" },
    summary: (errors: number, files: number, domain: number) =>
      `${errors} errors in ${files} files, ${domain} in service code`,
    wrong: (n: number, of: number) =>
      `${n.toLocaleString("en-US")} / ${of.toLocaleString("en-US")}`,
    fixCaption: "Math.floor  ->  Math.round",
    testRow: (amount: number, got: number) => `${amount}  ->  ${got}`,
    fixSummary: (direct: number, acl: number) => `fixed in: direct ${direct} / layer ${acl}`,
    eslint: "ESLint no-restricted-imports",
    exempt: "allowed",
    eslintSummary: (direct: number, acl: number) =>
      `flagged files: direct ${direct} / layer ${acl}`,
  },
} as const satisfies Record<Locale, unknown>;
