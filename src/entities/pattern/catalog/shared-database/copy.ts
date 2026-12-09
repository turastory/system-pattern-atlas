import type {
  CaptionKey,
  SceneId,
  ServiceId,
} from "@/entities/pattern/catalog/shared-database/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the shared-database scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "공유 데이터베이스",
    service: { customer: "고객", order: "주문", billing: "청구" } satisfies Record<
      ServiceId,
      string
    >,
    sharedDb: "공유 DB",
    ownDb: "전용 DB",
    api: "API",
    header: {
      shared: "세 팀, 한 스키마",
      rename: "열 이름 변경 뒤(로컬 실행, SQLite)",
      typeChange: "열 타입 변경 뒤(로컬 실행, SQLite)",
      lock: "고객 팀 트랜잭션 중(로컬 실행, SQLite)",
      perService: "서비스별 DB와 API(로컬 실행, SQLite)",
      lint: "스키마 도메인 린터(로컬 실행, Go)",
    } satisfies Record<SceneId, string>,
    caption: {
      query: "SELECT",
      migrateRename: "RENAME COLUMN email",
      migrateType: "credit_limit을 TEXT로",
      noSuchColumn: "no such column: c.email",
      wrongRows: "오류 없이 다른 행",
      holdLock: "BEGIN IMMEDIATE",
      busy: "INSERT INTO orders: database is locked",
      apiCall: "contact(id)",
      ownMigration: "자기 DB에서 마이그레이션",
      sameAnswer: "같은 응답",
      lintRow: "질의 검사",
    } satisfies Record<CaptionKey, string>,
    failed: (failed: number, total: number) => `실패한 질의 ${failed}/${total}`,
    otherTeams: (n: number) => `다른 팀 질의 ${n}개`,
    changedRows: (before: number, after: number) => `big_accounts ${before}행에서 ${after}행`,
    noErrors: "오류 0건",
    busy: (busy: number, attempts: number) => `잠김 ${busy}/${attempts}`,
    otherTable: "다른 테이블",
    perService: (failed: number, changed: number) => `실패 ${failed}, 바뀐 응답 ${changed}`,
    migrations: (n: number) => `마이그레이션 ${n}번`,
    crossing: "위반",
    inside: "통과",
    lintTotal: (cross: number, total: number) => `${total}개 중 ${cross}개 위반`,
  },
  en: {
    title: "Shared database",
    service: { customer: "customer", order: "order", billing: "billing" } satisfies Record<
      ServiceId,
      string
    >,
    sharedDb: "shared DB",
    ownDb: "own DB",
    api: "API",
    header: {
      shared: "Three teams, one schema",
      rename: "After a column rename (local run, SQLite)",
      typeChange: "After a column type change (local run, SQLite)",
      lock: "During the customer team's transaction (local run, SQLite)",
      perService: "Database per service with an API (local run, SQLite)",
      lint: "Schema domain linter (local run, Go)",
    } satisfies Record<SceneId, string>,
    caption: {
      query: "SELECT",
      migrateRename: "RENAME COLUMN email",
      migrateType: "credit_limit to TEXT",
      noSuchColumn: "no such column: c.email",
      wrongRows: "other rows, no error",
      holdLock: "BEGIN IMMEDIATE",
      busy: "INSERT INTO orders: database is locked",
      apiCall: "contact(id)",
      ownMigration: "migration in its own DB",
      sameAnswer: "same answer",
      lintRow: "checking queries",
    } satisfies Record<CaptionKey, string>,
    failed: (failed: number, total: number) => `failed queries ${failed}/${total}`,
    otherTeams: (n: number) => `${n} of other teams`,
    changedRows: (before: number, after: number) => `big_accounts ${before} rows, now ${after}`,
    noErrors: "0 errors",
    busy: (busy: number, attempts: number) => `locked ${busy}/${attempts}`,
    otherTable: "another table",
    perService: (failed: number, changed: number) => `failed ${failed}, changed ${changed}`,
    migrations: (n: number) => `${n} migrations`,
    crossing: "crosses",
    inside: "inside",
    lintTotal: (cross: number, total: number) => `${cross} of ${total} cross`,
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
