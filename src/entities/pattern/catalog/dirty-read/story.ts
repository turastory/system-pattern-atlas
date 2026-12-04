import type { RunKey } from "@/entities/pattern/catalog/dirty-read/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/dirty-read.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 research/verify/dirty-read/results.tsv에 기록한 실제 실행을 재생합니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation loops. */
  readonly scene: RunKey;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  uncommitted: { db: "mysql", isolation: "READ UNCOMMITTED", mode: "rollback" },
  sharedLock: { db: "mysql", isolation: "SERIALIZABLE", mode: "rollback" },
  committedVersion: { db: "mysql", isolation: "READ COMMITTED", mode: "rollback" },
  postgres: { db: "postgresql", isolation: "READ UNCOMMITTED", mode: "rollback" },
} as const satisfies Record<string, RunKey>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "더티 리드",
        gloss: "다른 트랜잭션이 고쳤지만 아직 커밋하지 않은 값을 읽는 현상입니다.",
      },
      {
        term: "공유 잠금",
        gloss:
          "읽는 트랜잭션이 행에 거는 잠금입니다. 다른 트랜잭션이 쥔 배타 잠금과 충돌해, 쓰는 트랜잭션이 끝날 때까지 기다립니다.",
      },
      {
        term: "MVCC",
        gloss: "행의 여러 버전을 두고, 읽는 쪽에 커밋된 버전을 보여 주는 동시성 제어 방식입니다.",
        slug: "mvcc",
      },
      {
        term: "READ UNCOMMITTED",
        gloss:
          "ANSI 격리 수준 중 가장 약한 단계로, 더티 리드를 허용합니다. PostgreSQL에서는 READ COMMITTED처럼 동작합니다.",
        slug: "isolation-levels",
      },
    ],
    chapters: [
      {
        keyword: "더티 리드",
        title: "커밋 전 값을 읽기",
        scene: SCENES.uncommitted,
        body: [
          "T1이 마지막 재고를 팔아 stock을 1에서 0으로 바꿨지만 아직 커밋하지 않았습니다. 이때 T2가 재고를 읽습니다. 다른 트랜잭션이 커밋하지 않은 변경을 읽는 것이 **더티 리드**입니다.",
          "이 장면은 MySQL 8.4.13 InnoDB의 READ UNCOMMITTED에서 관찰한 실행입니다. T2는 0을 읽었고, T1이 롤백한 뒤 같은 조회는 1을 돌려줬습니다. InnoDB READ UNCOMMITTED는 SELECT를 잠그지 않고 실행하며, MySQL 문서는 이를 dirty read라고 부릅니다.",
        ],
        note: {
          kind: "limit",
          text: "T2가 0을 보고 품절로 판단했다면, 그 근거는 한 번도 커밋된 적 없는 값입니다. Berenson 등은 이런 값을 실제로 존재한 적 없는 값이라고 썼습니다. 그렇다면 다른 트랜잭션이 쓰고 있는 행은 그 트랜잭션이 끝날 때까지 읽지 못하게 하면 어떨까요?",
        },
      },
      {
        keyword: "공유 잠금",
        title: "쓰는 중인 행 읽기를 기다리기",
        scene: SCENES.sharedLock,
        body: [
          "잠금으로 구현한 격리 수준은 읽을 때 **공유 잠금**을 겁니다. 쓰는 트랜잭션은 배타 잠금을 커밋이나 롤백까지 쥐므로, 읽는 쪽은 그때까지 기다립니다. Berenson 등의 잠금 표에서 READ COMMITTED는 짧은 읽기 잠금과 긴 쓰기 잠금으로 정의됩니다.",
          "InnoDB는 READ COMMITTED와 REPEATABLE READ의 일반 SELECT를 잠그지 않는 일관 읽기로 처리합니다. SERIALIZABLE에서는 autocommit이 꺼져 있으면 일반 SELECT를 __SELECT ... FOR SHARE__로 바꿔 공유 잠금을 겁니다. 이 장면에서 T2의 SELECT는 T1이 롤백할 때까지 기다린 뒤 1을 읽었습니다.",
        ],
        note: {
          kind: "cost",
          text: "읽기가 쓰는 트랜잭션이 끝날 때까지 기다립니다. SQL Server의 기본 READ COMMITTED도 공유 잠금으로 이렇게 동작합니다. 그렇다면 기다리지 않고 마지막으로 커밋된 값을 읽을 수는 없을까요?",
        },
      },
      {
        keyword: "MVCC",
        title: "커밋된 버전 읽기",
        scene: SCENES.committedVersion,
        body: [
          "**MVCC**(다중 버전 동시성 제어)는 행의 이전 버전을 남겨 두고, 읽는 쪽에 커밋된 버전을 보여 줍니다. InnoDB READ COMMITTED는 일관 읽기마다 새 스냅샷을 만들어 읽습니다.",
          "이 장면에서 T2는 기다리지 않고 커밋된 1을 읽었습니다. InnoDB REPEATABLE READ에서도 결과가 같았습니다. SQL Server도 READ_COMMITTED_SNAPSHOT을 켜면 같은 READ COMMITTED를 잠금 대신 행 버전으로 구현합니다.",
        ],
        note: {
          kind: "cost",
          text: "이전 버전을 다시 만들 수 있어야 합니다. InnoDB는 메모리의 레코드 사본에 undo 로그를 적용해 이전 버전을 만듭니다. 그렇다면 PostgreSQL에서 READ UNCOMMITTED를 고르면 더티 리드가 날까요?",
        },
      },
      {
        keyword: "READ UNCOMMITTED",
        title: "PostgreSQL에는 없는 더티 리드",
        scene: SCENES.postgres,
        body: [
          "PostgreSQL은 네 수준 이름을 모두 받지만 구현은 셋입니다. **READ UNCOMMITTED**는 READ COMMITTED처럼 동작하고, 문서의 표는 이 수준의 더티 리드를 Allowed, but not in PG로 표시합니다.",
          "이 장면은 PostgreSQL 17.12 READ UNCOMMITTED의 실행입니다. T2는 기다리지 않고 커밋된 1을 읽었습니다. 네 수준 모두 결과가 같았습니다.",
        ],
        note: {
          kind: "limit",
          text: "READ COMMITTED는 문장마다 커밋된 값을 읽습니다. T1이 커밋한 실행에서 두 DB의 READ COMMITTED 모두 T2의 두 읽기가 1과 0으로 달랐습니다. 이것은 [반복 불가능한 읽기](non-repeatable-read)이고, REPEATABLE READ에서는 두 번 모두 1이었습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Dirty read",
        gloss: "Reading a value another transaction changed but has not committed yet.",
      },
      {
        term: "Shared lock",
        gloss:
          "A lock a reading transaction takes on a row. It conflicts with another transaction's exclusive lock, so the reader waits until the writer ends.",
      },
      {
        term: "MVCC",
        gloss:
          "Concurrency control that keeps several versions of a row and shows readers a committed one.",
        slug: "mvcc",
      },
      {
        term: "READ UNCOMMITTED",
        gloss:
          "The weakest ANSI isolation level, which allows dirty reads. In PostgreSQL it behaves like READ COMMITTED.",
        slug: "isolation-levels",
      },
    ],
    chapters: [
      {
        keyword: "Dirty read",
        title: "Read a value before it commits",
        scene: SCENES.uncommitted,
        body: [
          "T1 sells the last unit and changes stock from 1 to 0, but hasn't committed. Now T2 reads the stock. Reading a change another transaction hasn't committed is a **dirty read**.",
          "This scene was observed on MySQL 8.4.13 InnoDB at READ UNCOMMITTED. T2 read 0, and after T1 rolled back the same query returned 1. InnoDB READ UNCOMMITTED runs SELECT without locks, and the MySQL manual calls this a dirty read.",
        ],
        note: {
          kind: "limit",
          text: "If T2 saw 0 and marked the product sold out, it acted on a value that was never committed. Berenson et al. describe such a value as one that never really existed. So what if a row another transaction is writing couldn't be read until that transaction ends?",
        },
      },
      {
        keyword: "Shared lock",
        title: "Wait to read a row being written",
        scene: SCENES.sharedLock,
        body: [
          "An isolation level built on locks takes a **shared lock** to read. A writer holds its exclusive lock until it commits or rolls back, so the reader waits until then. In Berenson et al.'s locking table, READ COMMITTED is short read locks with long write locks.",
          "InnoDB runs plain SELECTs at READ COMMITTED and REPEATABLE READ as consistent reads without locks. At SERIALIZABLE with autocommit off, it turns a plain SELECT into __SELECT ... FOR SHARE__, which takes a shared lock. In this scene T2's SELECT waited until T1 rolled back, then read 1.",
        ],
        note: {
          kind: "cost",
          text: "Reads wait for the writing transaction to end. SQL Server's default READ COMMITTED behaves this way too, with shared locks. So could a reader skip the wait and read the last committed value?",
        },
      },
      {
        keyword: "MVCC",
        title: "Read the committed version",
        scene: SCENES.committedVersion,
        body: [
          "**MVCC** (multiversion concurrency control) keeps earlier versions of a row and shows readers a committed one. At InnoDB READ COMMITTED each consistent read sets and reads its own fresh snapshot.",
          "In this scene T2 read the committed 1 without waiting. InnoDB REPEATABLE READ gave the same result. SQL Server, too, implements the same READ COMMITTED with row versions instead of locks once READ_COMMITTED_SNAPSHOT is on.",
        ],
        note: {
          kind: "cost",
          text: "Earlier versions have to be rebuilt on demand. InnoDB reconstructs them by applying undo logs to an in-memory copy of the record. So does choosing READ UNCOMMITTED in PostgreSQL give a dirty read?",
        },
      },
      {
        keyword: "READ UNCOMMITTED",
        title: "No dirty reads in PostgreSQL",
        scene: SCENES.postgres,
        body: [
          "PostgreSQL accepts all four level names but implements three. **READ UNCOMMITTED** behaves like READ COMMITTED, and the table in its docs marks dirty reads at this level as Allowed, but not in PG.",
          "This scene is the PostgreSQL 17.12 READ UNCOMMITTED run. T2 read the committed 1 without waiting. All four levels gave the same result.",
        ],
        note: {
          kind: "limit",
          text: "READ COMMITTED reads committed data per statement. In the runs where T1 committed, T2's two reads returned 1 and then 0 at READ COMMITTED in both databases. That is a [non-repeatable read](non-repeatable-read); at REPEATABLE READ both reads returned 1.",
        },
      },
    ],
  },
};
