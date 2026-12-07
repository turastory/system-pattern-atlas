import type { Locale } from "@/shared/i18n/locale";

/** Words on the repository scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "도메인 코드가 SQL을 직접 쓸 때와 리포지토리를 거칠 때",
    thumbTitle:
      "주문 50건 화면을 제네릭 리포지토리는 쿼리 51개로, 화면에 맞춘 메서드는 쿼리 1개로 읽는 모습",
    db: "SQLite: customers, orders",
    schemaBefore: "customers.email",
    schemaAfter: "customers.email_address",
    rename: "컬럼 이름 변경",
    domain: "도메인 코드",
    sqlCount: (n: number) => `SQL ${n}`,
    inlineSummary: (sites: number, files: number) =>
      `SQL 문자열 ${sites}개, 도메인 파일 ${files}개`,
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    renameSummary: (files: number, domain: number, added: number, removed: number) =>
      `바뀐 파일 ${files}개, 도메인 ${domain}개, +${added} -${removed}줄`,
    repository: "CustomerRepository",
    sqlRepo: "sqlRepositories.ts",
    memoryRepo: "인메모리 페이크",
    blocked: "node:sqlite를 막고 도메인 테스트 실행",
    inlineRow: "인라인 SQL",
    repoRow: "리포지토리",
    pass: "통과",
    fail: "실패",
    fakeSummary: (inline: number, repo: number, total: number) =>
      `DB 없이 통과: ${inline}/${total}, ${repo}/${total}`,
    genericCalls: "findAll 1번, 주문마다 findById",
    statements: (n: number) => `문장 ${n}`,
    rows: (n: number) => `행 ${n.toLocaleString("ko-KR")}`,
    genericSummary: (statements: number, rows: number, page: number) =>
      `${page}줄 화면에 문장 ${statements}개, 행 ${rows.toLocaleString("ko-KR")}개`,
    approach: { generic: "제네릭", batched: "IN 한 번", shaped: "화면용 JOIN" },
    shapedSummary: (a: number, b: number, c: number) => `같은 화면: 문장 ${a} / ${b} / ${c}`,
  },
  en: {
    title: "Domain code writing SQL itself, and going through a repository",
    thumbTitle:
      "A screen of 50 orders read with 51 queries through a generic repository and with 1 query through a method shaped for it",
    db: "SQLite: customers, orders",
    schemaBefore: "customers.email",
    schemaAfter: "customers.email_address",
    rename: "column renamed",
    domain: "domain code",
    sqlCount: (n: number) => `SQL ${n}`,
    inlineSummary: (sites: number, files: number) =>
      `${sites} SQL strings in ${files} domain files`,
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    renameSummary: (files: number, domain: number, added: number, removed: number) =>
      `${files} files changed, ${domain} domain, +${added} -${removed} lines`,
    repository: "CustomerRepository",
    sqlRepo: "sqlRepositories.ts",
    memoryRepo: "in-memory fake",
    blocked: "domain tests with node:sqlite blocked",
    inlineRow: "inline SQL",
    repoRow: "repository",
    pass: "pass",
    fail: "fail",
    fakeSummary: (inline: number, repo: number, total: number) =>
      `pass without a DB: ${inline}/${total}, ${repo}/${total}`,
    genericCalls: "findAll once, findById per order",
    statements: (n: number) => `statements ${n}`,
    rows: (n: number) => `rows ${n.toLocaleString("en-US")}`,
    genericSummary: (statements: number, rows: number, page: number) =>
      `${statements} statements, ${rows.toLocaleString("en-US")} rows for ${page} lines`,
    approach: { generic: "generic", batched: "one IN", shaped: "screen JOIN" },
    shapedSummary: (a: number, b: number, c: number) =>
      `same screen: ${a} / ${b} / ${c} statements`,
  },
} as const satisfies Record<Locale, unknown>;
