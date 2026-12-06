import type { SceneId } from "@/entities/pattern/catalog/schema-migration/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/schema-migration.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/schema-migration에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12와 mysql:8.4.13 기본 설정, 호스트 Node 24 클라이언트).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "버전 관리 마이그레이션",
        gloss:
          "스키마 변경을 번호 붙은 스크립트로 버전 관리하고, 장부 테이블에 적용 내역을 남기며 순서대로 한 번씩 적용하는 방식입니다.",
      },
      {
        term: "트랜잭션 DDL",
        gloss:
          "CREATE TABLE이나 ALTER TABLE 같은 DDL도 트랜잭션 안에서 실행하고 롤백할 수 있는 성질입니다. PostgreSQL은 지원하고 MySQL은 지원하지 않습니다.",
      },
      {
        term: "테이블 재작성",
        gloss:
          "DDL이 테이블과 인덱스의 모든 행을 새 파일에 다시 쓰는 일입니다. 그동안 ACCESS EXCLUSIVE 잠금을 쥡니다.",
      },
      {
        term: "잠금 대기열",
        gloss:
          "잠금을 얻지 못한 요청이 서는 줄입니다. 기다리는 잠금과 충돌하는 요청은 그 뒤에 섭니다.",
      },
      {
        term: "lock_timeout",
        gloss: "PostgreSQL에서 잠금을 정한 시간보다 오래 기다린 문을 중단하는 설정입니다.",
      },
      {
        term: "CREATE INDEX CONCURRENTLY",
        gloss: "PostgreSQL에서 테이블의 쓰기를 막지 않고 인덱스를 만드는 방식입니다.",
      },
      {
        term: "확장 후 축소",
        gloss:
          "새 구조를 먼저 더하고 옮긴 뒤 옛 구조를 지워, 배포 중에 함께 도는 두 버전이 모두 동작하게 하는 변경 방식입니다.",
        slug: "expand-contract",
      },
    ],
    chapters: [
      {
        keyword: "버전 관리 마이그레이션",
        title: "번호 붙은 스크립트를 순서대로 한 번씩 적용하기",
        scene: "ledger",
        body: [
          "가장 단순한 방법은 DB마다 ALTER TABLE을 손으로 실행하는 것입니다. 그러면 DB마다 어디까지 바뀌었는지 기록이 남지 않습니다. Sadalage와 Fowler는 모든 DB 변경을 버전 관리하는 스크립트로 두고, 순번으로 적용 순서를 지키라고 합니다. 이것이 **버전 관리 마이그레이션**입니다.",
          "실행기는 __schema_migrations__ 같은 장부 테이블에 적용한 버전을 남기고, 다음 실행에서 그 뒤의 파일만 적용합니다. Flyway는 파일마다 버전, 설명, 체크섬을 두고 대상 DB에 순서대로 정확히 한 번 적용합니다. 이 장면은 한 머신에서 기록한 로컬 실행입니다. 이 페이지의 migrate.ts가 Docker의 PostgreSQL 17.12에 V1부터 V3까지 적용했고, 이미 적용한 V1의 varchar(200)을 varchar(320)으로 고치자 checksum mismatch V1으로 실행을 거부했습니다.",
        ],
        note: {
          kind: "limit",
          text: "파일 하나에 문이 여럿이면 중간 문이 실패할 수 있습니다. 앞의 문은 적용됐는데 장부에는 기록되지 않았다면, 다음 실행은 어디서 시작해야 할까요?",
        },
      },
      {
        keyword: "트랜잭션 DDL",
        title: "실패한 마이그레이션을 통째로 되돌리기",
        scene: "failure",
        body: [
          "V3에 두 문을 넣었습니다. plan 컬럼을 더하고, 없는 plan_id 컬럼에 인덱스를 만듭니다. migrate.ts는 파일 하나와 장부 기록을 한 트랜잭션으로 감쌉니다. PostgreSQL은 DDL도 트랜잭션 안에서 되돌리는 **트랜잭션 DDL**을 지원해, 두 번째 문이 실패하자 V3 전체가 롤백됐습니다. 컬럼은 id, email, display_name 그대로였고 장부는 1, 2였으며, 고친 V3는 다음 실행에서 적용됐습니다.",
          "MySQL 8.4.13에서는 같은 파일이 다르게 끝났습니다. MySQL의 DDL은 실행 전에 현재 트랜잭션을 암묵적으로 커밋하므로 ROLLBACK이 첫 번째 ALTER를 되돌리지 못합니다. 장부에는 V3가 없는데 plan 컬럼이 남았고, 고친 V3는 Duplicate column name 'plan'으로 실패했으며, plan 컬럼을 손으로 지운 뒤에야 적용됐습니다. MySQL 8.0부터 InnoDB 테이블에 쓰이는 원자적 DDL은 DDL 문 하나를 통째로 커밋하거나 되돌릴 뿐, 여러 문을 한 트랜잭션으로 묶지는 못합니다. Rails 가이드도 DDL 트랜잭션이 없는 DB에서는 성공한 부분을 손으로 되돌려야 한다고 적습니다. golang-migrate는 실패한 버전에 dirty 표시를 남겨 사람이 고칠 때까지 다음 마이그레이션을 막습니다.",
        ],
        note: {
          kind: "limit",
          text: "PostgreSQL에서는 실패해도 깨끗하게 되돌아갑니다. 그런데 성공하는 DDL도 운영 중인 테이블에서는 요청을 멈출 수 있습니다. 초당 200건을 받는 100만 행 테이블에 ALTER TABLE을 걸면 어떻게 될까요?",
        },
      },
      {
        keyword: "테이블 재작성",
        title: "테이블을 다시 쓰는 DDL 가려내기",
        scene: "rewrite",
        body: [
          "PostgreSQL의 ALTER TABLE은 따로 적지 않으면 ACCESS EXCLUSIVE 잠금을 잡고, 이 잠금은 SELECT까지 막습니다. 잠금을 쥐는 시간은 DDL이 테이블을 다시 쓰는지에 달렸습니다. PostgreSQL 문서대로 기본값 없는 컬럼과 상수 기본값 컬럼은 카탈로그만 바꾸고, 휘발성 기본값과 타입 변경은 테이블과 인덱스를 통째로 다시 씁니다. 이것이 **테이블 재작성**입니다.",
          "orders 100만 행에 초당 200건의 읽기와 갱신을 보내며 DDL을 하나씩 실행했습니다. ADD COLUMN은 10ms, DEFAULT 'new'는 4ms였고 100ms를 넘은 요청은 0건이었습니다. DEFAULT gen_random_uuid()는 1,203ms 동안 테이블을 다시 썼고 요청 221건이 100ms를 넘었습니다. ALTER COLUMN TYPE bigint는 1,295ms에 237건이었습니다. 기본값 없는 NOT NULL 컬럼은 기존 행에 NULL이 들어가므로 contains null values 오류로 거부됐습니다. strong_migrations는 휘발성 기본값 컬럼을 기본값 없이 더한 뒤 기본값을 바꾸라고 권합니다.",
        ],
        note: {
          kind: "limit",
          text: "재작성하지 않는 DDL도 잠깐은 ACCESS EXCLUSIVE를 잡습니다. 그 잠금을 바로 얻지 못하면 어떻게 될까요?",
        },
      },
      {
        keyword: "잠금 대기열",
        title: "긴 트랜잭션 뒤에서 기다리는 ALTER가 모든 쿼리를 막는 문제",
        scene: "queue",
        body: [
          "PostgreSQL의 잠금은 보통 트랜잭션이 끝날 때까지 유지됩니다. 500ms에 orders를 읽고 3,500ms까지 열려 있는 트랜잭션을 두고, 1,000ms에 ADD COLUMN을 실행했습니다. ALTER는 그 트랜잭션의 ACCESS SHARE와 충돌해 기다렸고, 그 뒤에 온 읽기와 갱신은 기다리는 ACCESS EXCLUSIVE와 충돌해 ALTER 뒤에 줄을 섰습니다. 이 줄이 **잠금 대기열**입니다.",
          "ADD COLUMN은 2,503ms 만에 끝났는데, 트랜잭션이 커밋된 지 2ms 뒤였습니다. 그동안 요청 901건 중 486건이 100ms를 넘었고 가장 느린 요청은 2,500ms였습니다. GoCardless는 같은 일로 약 15초 동안 API가 멈췄고, 그 ALTER는 백업에서 다시 돌리자 수백 ms였습니다. MySQL에서 생기는 같은 줄은 [메타데이터 잠금](metadata-lock)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "ALTER 자체는 짧은데, 기다리는 동안 모든 요청을 막습니다. 기다리는 시간에 상한을 두면 어떨까요?",
        },
      },
      {
        keyword: "lock_timeout",
        title: "잠금 대기에 상한을 두고 다시 시도하기",
        scene: "timeout",
        body: [
          "PostgreSQL의 **lock_timeout**은 잠금을 정한 시간보다 오래 기다린 문을 중단합니다. 기본값 0은 시간 제한이 없다는 뜻입니다. PostgreSQL 문서는 모든 세션에 걸리므로 postgresql.conf에 두지 말라고 하고, GoCardless와 strong_migrations는 마이그레이션에 짧은 lock_timeout을 두라고 권합니다.",
          "같은 긴 트랜잭션 앞에서 마이그레이션 세션에 lock_timeout = '200ms'를 두고, 물러날 때마다 500ms 쉬고 다시 시도했습니다. 네 번은 lock timeout으로 물러났고, 트랜잭션이 끝난 뒤 다섯 번째 시도가 3,821ms에 성공했습니다. 100ms를 넘은 요청은 486건에서 83건으로, 가장 느린 요청은 2,500ms에서 204ms로 줄었습니다.",
        ],
        note: {
          kind: "cost",
          text: "시도할 때마다 200ms씩은 여전히 막고, 마이그레이션은 재시도만큼 늦어집니다. 기다림이 아니라 작업 자체가 긴 DDL, 예를 들어 인덱스 만들기는 어떻게 할까요?",
        },
      },
      {
        keyword: "CREATE INDEX CONCURRENTLY",
        title: "쓰기를 막지 않고 인덱스 만들기",
        scene: "index",
        body: [
          "일반 CREATE INDEX는 SHARE 잠금을 잡아 끝날 때까지 쓰기를 막고 읽기는 막지 않습니다. 같은 부하에서 customer_id 인덱스는 163ms 걸렸고, 100ms를 넘은 요청 7건은 모두 갱신이었습니다. **CREATE INDEX CONCURRENTLY**는 쓰기를 막는 잠금 없이 만듭니다. created_at 인덱스는 256ms 걸렸고 100ms를 넘은 요청은 0건이었습니다.",
          "CONCURRENTLY는 트랜잭션 블록 안에서 실행할 수 없어, 파일마다 트랜잭션으로 감싸는 실행기에서는 따로 빼야 합니다. Rails는 이럴 때 disable_ddl_transaction!으로 자동 트랜잭션을 끕니다. 도중에 실패하면 INVALID 인덱스가 남습니다. MySQL에서 테이블을 오래 잠그지 않고 바꾸는 방법은 [온라인 DDL](online-ddl)에 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "여기까지는 DDL 하나를 안전하게 거는 방법입니다. 컬럼 이름 변경처럼 배포 중에 함께 도는 옛 앱이 깨지는 변경은 마이그레이션 하나로 풀리지 않습니다. 그런 변경은 **확장 후 축소**로 여러 마이그레이션에 나눠 배포합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Versioned migration",
        gloss:
          "Schema changes kept as numbered scripts under version control, applied once each in order, with a ledger table recording what ran.",
      },
      {
        term: "Transactional DDL",
        gloss:
          "DDL such as CREATE TABLE or ALTER TABLE that runs inside a transaction and can be rolled back. PostgreSQL has it; MySQL does not.",
      },
      {
        term: "Table rewrite",
        gloss:
          "A DDL writing every row of a table and its indexes into new files, holding ACCESS EXCLUSIVE meanwhile.",
      },
      {
        term: "Lock queue",
        gloss:
          "The line of requests waiting for a lock. Requests that conflict with a waiting lock line up behind it.",
      },
      {
        term: "lock_timeout",
        gloss:
          "A PostgreSQL setting that aborts a statement waiting longer than the given time for a lock.",
      },
      {
        term: "CREATE INDEX CONCURRENTLY",
        gloss: "Building a PostgreSQL index without blocking writes to the table.",
      },
      {
        term: "Expand and Contract",
        gloss:
          "Adding the new structure first, moving over, and removing the old one last, so both versions running during a deploy keep working.",
        slug: "expand-contract",
      },
    ],
    chapters: [
      {
        keyword: "Versioned migration",
        title: "Apply numbered scripts once each, in order",
        scene: "ledger",
        body: [
          "The simplest way is to run ALTER TABLE by hand on each database. Then nothing records how far each database has changed. Sadalage and Fowler say to keep every database change as a script under version control, with a sequence number that keeps the order. This is a **versioned migration**.",
          "The runner records applied versions in a ledger table such as __schema_migrations__ and applies only later files on the next run. Flyway gives every file a version, a description and a checksum, and applies it to each target database in order exactly once. This scene is a local run recorded on one machine. This page's migrate.ts applied V1 to V3 on PostgreSQL 17.12 in Docker; after the applied V1 was edited from varchar(200) to varchar(320), it refused to run with checksum mismatch V1.",
        ],
        note: {
          kind: "limit",
          text: "A file with several statements can fail halfway. If the first statements took effect but the ledger has no row, where should the next run start?",
        },
      },
      {
        keyword: "Transactional DDL",
        title: "Roll a failed migration back whole",
        scene: "failure",
        body: [
          "V3 got two statements: add a plan column, then index a plan_id column that does not exist. migrate.ts wraps each file and its ledger row in one transaction. PostgreSQL supports **transactional DDL**, which rolls back DDL like any other statement, so when the second statement failed all of V3 rolled back. The columns stayed id, email, display_name, the ledger said 1, 2, and the fixed V3 applied on the next run.",
          "On MySQL 8.4.13 the same file ended differently. MySQL implicitly commits the current transaction before a DDL statement, so ROLLBACK cannot undo the first ALTER. The ledger had no V3 but the plan column stayed, the fixed V3 failed with Duplicate column name 'plan', and it applied only after the column was dropped by hand. Atomic DDL, which MySQL 8.0 and later use for InnoDB tables, commits or rolls back one DDL statement as a whole, but it cannot group several statements in one transaction. The Rails guide also says that on databases without DDL transactions the parts that succeeded must be undone manually. golang-migrate marks a failed version dirty and blocks further migrations until a person fixes it.",
        ],
        note: {
          kind: "limit",
          text: "On PostgreSQL even a failure rolls back cleanly. But a DDL that succeeds can still stall requests on a busy table. What happens with an ALTER TABLE on a 1-million-row table taking 200 requests a second?",
        },
      },
      {
        keyword: "Table rewrite",
        title: "Tell apart the DDL that rewrites the table",
        scene: "rewrite",
        body: [
          "PostgreSQL's ALTER TABLE takes an ACCESS EXCLUSIVE lock unless noted otherwise, and that lock blocks even SELECT. How long it is held depends on whether the DDL rewrites the table. As the PostgreSQL docs say, a column without a default or with a constant default changes only the catalog, while a volatile default or a type change rewrites the whole table and its indexes. This is a **table rewrite**.",
          "One DDL at a time ran on 1 million rows of orders taking 200 reads and updates a second. ADD COLUMN took 10 ms and DEFAULT 'new' 4 ms, with 0 requests over 100 ms. DEFAULT gen_random_uuid() rewrote the table for 1,203 ms, and 221 requests took over 100 ms. ALTER COLUMN TYPE bigint took 1,295 ms with 237. A NOT NULL column without a default would put NULL in existing rows, so it was refused with contains null values. strong_migrations advises adding a column without its volatile default and changing the default afterwards.",
        ],
        note: {
          kind: "limit",
          text: "A DDL that does not rewrite still takes ACCESS EXCLUSIVE for a moment. What if it cannot get that lock right away?",
        },
      },
      {
        keyword: "Lock queue",
        title: "An ALTER waiting behind a long transaction blocks every query",
        scene: "queue",
        body: [
          "PostgreSQL normally holds a lock until the transaction ends. A transaction read orders at 500 ms and stayed open until 3,500 ms, and an ADD COLUMN started at 1,000 ms. The ALTER conflicted with that transaction's ACCESS SHARE and waited; the reads and updates arriving after it conflicted with the waiting ACCESS EXCLUSIVE and lined up behind the ALTER. That line is the **lock queue**.",
          "The ADD COLUMN finished after 2,503 ms, 2 ms after the transaction committed. Meanwhile 486 of 901 requests took over 100 ms and the slowest took 2,500 ms. GoCardless lost its API for about 15 seconds this way, with an ALTER that took a few hundred milliseconds when rerun on a backup. The same line on MySQL is covered under [metadata lock](metadata-lock).",
        ],
        note: {
          kind: "limit",
          text: "The ALTER itself is short, yet it blocks every request while it waits. What if the wait had a limit?",
        },
      },
      {
        keyword: "lock_timeout",
        title: "Cap the lock wait and try again",
        scene: "timeout",
        body: [
          "PostgreSQL's **lock_timeout** aborts a statement that waits longer than the given time for a lock. The default, 0, means no limit. The PostgreSQL docs advise against setting it in postgresql.conf because it would affect all sessions, and GoCardless and strong_migrations recommend a short lock_timeout for migrations.",
          "In front of the same long transaction, the migration session set lock_timeout = '200ms' and retried 500 ms after each failure. Four attempts gave up with lock timeout, and the fifth went through at 3,821 ms, after the transaction ended. Requests over 100 ms fell from 486 to 83, and the slowest from 2,500 ms to 204 ms.",
        ],
        note: {
          kind: "cost",
          text: "Each attempt still blocks for up to 200 ms, and the migration runs late by its retries. What about a DDL whose work, not its wait, is long, such as building an index?",
        },
      },
      {
        keyword: "CREATE INDEX CONCURRENTLY",
        title: "Build an index without blocking writes",
        scene: "index",
        body: [
          "A plain CREATE INDEX takes a SHARE lock, blocking writes but not reads until it ends. Under the same load an index on customer_id took 163 ms, and all 7 requests over 100 ms were updates. **CREATE INDEX CONCURRENTLY** builds without locks that block writes: an index on created_at took 256 ms with 0 requests over 100 ms.",
          "CONCURRENTLY cannot run inside a transaction block, so a runner that wraps each file in a transaction has to leave it out. Rails turns the automatic transaction off with disable_ddl_transaction! for this. A failed build leaves an INVALID index behind. Ways to change a MySQL table without long locks are under [online DDL](online-ddl).",
        ],
        note: {
          kind: "limit",
          text: "So far this is about running one DDL safely. A change such as renaming a column, which breaks the old app still running during a deploy, has no single-migration answer. Such changes go out as several migrations with **Expand and Contract**.",
        },
      },
    ],
  },
};
