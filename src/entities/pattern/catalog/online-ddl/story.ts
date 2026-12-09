import type { Params } from "@/entities/pattern/catalog/online-ddl/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/online-ddl.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 research/verify/online-ddl/results.tsv에 기록한 실제 실행을 재생합니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation loops. */
  readonly scene: Params;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  copy: { scenario: "copy-add-index" },
  inplace: { scenario: "inplace-add-index" },
  instant: { scenario: "instant-add-column" },
  concurrently: { scenario: "pg-create-index-concurrently" },
  shadow: { scenario: "pt-osc-add-column" },
} as const satisfies Record<string, Params>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "ALGORITHM=COPY",
        gloss:
          "MySQL이 새 테이블을 만들어 행을 모두 복사하는 방식입니다. 복사하는 동안 쓰기를 막습니다.",
      },
      {
        term: "ALGORITHM=INPLACE",
        gloss:
          "MySQL이 테이블을 복사하지 않고 제자리에서 바꾸는 방식입니다. LOCK=NONE이면 그동안 읽기와 쓰기가 계속됩니다.",
      },
      {
        term: "ALGORITHM=INSTANT",
        gloss:
          "MySQL이 데이터 사전의 메타데이터만 바꾸는 방식입니다. MySQL 8.4에서 컬럼 추가와 삭제의 기본값입니다.",
      },
      {
        term: "CREATE INDEX CONCURRENTLY",
        gloss:
          "PostgreSQL이 쓰기를 막지 않고 인덱스를 만드는 명령입니다. 테이블을 두 번 읽고 기존 트랜잭션을 기다립니다.",
      },
      {
        term: "그림자 테이블",
        gloss:
          "gh-ost와 pt-online-schema-change가 바뀐 구조로 만들어 행을 복사하고 변경을 따라 적용한 뒤 원래 테이블과 바꾸는 테이블입니다.",
      },
      {
        term: "메타데이터 잠금",
        gloss:
          "테이블 구조를 쓰는 동안 바뀌지 않게 잡는 잠금입니다. 온라인 DDL도 끝에 배타 잠금을 잠깐 잡습니다.",
        slug: "metadata-lock",
      },
    ],
    chapters: [
      {
        keyword: "ALGORITHM=COPY",
        title: "테이블을 통째로 복사하기",
        scene: SCENES.copy,
        body: [
          "가장 단순한 방법은 바뀐 구조로 새 테이블을 만들고 행을 모두 옮기는 것입니다. MySQL의 **ALGORITHM=COPY**가 이 방식이고, 복사하는 동안 다른 세션의 쓰기를 막습니다. LOCK=NONE을 함께 주면 MySQL은 COPY에는 잠금이 필요하다며 거부합니다.",
          "이 장면은 MySQL 8.4.13에서 300만 행 테이블에 인덱스를 ALGORITHM=COPY로 추가한 실행입니다. ALTER는 6256ms 걸렸고 affected rows가 3000000이었습니다. 300ms 뒤 보낸 UPDATE 한 건은 5958ms를 기다렸다가 ALTER와 같은 순간에 끝났습니다.",
        ],
        note: {
          kind: "limit",
          text: "쓰기가 멈추는 시간은 테이블 크기만큼 늘어납니다. 그렇다면 인덱스를 추가하는 데 테이블 전체를 복사할 필요가 있을까요?",
        },
      },
      {
        keyword: "ALGORITHM=INPLACE",
        title: "복사 없이 제자리에서 인덱스 만들기",
        scene: SCENES.inplace,
        body: [
          "**ALGORITHM=INPLACE**는 테이블을 복사하지 않고 바꿉니다. 보조 인덱스 추가는 제자리에서 할 수 있고, LOCK=NONE이면 그동안 읽기와 쓰기가 계속됩니다.",
          "같은 인덱스를 ALGORITHM=INPLACE, LOCK=NONE으로 추가한 MySQL 8.4.13 실행에서 ALTER는 1252ms 걸렸고 테이블 ID가 그대로였습니다. 빌드 중에 보낸 UPDATE는 17ms에 끝났습니다.",
        ],
        note: {
          kind: "limit",
          text: "모든 변경이 제자리에서 되지는 않습니다. 컬럼 타입 변경은 ERROR 1846 Cannot change column type INPLACE로 거부되고 COPY가 필요합니다. 반대로 데이터를 건드릴 필요가 없는 변경이라면 더 줄일 수 있지 않을까요?",
        },
      },
      {
        keyword: "ALGORITHM=INSTANT",
        title: "메타데이터만 바꾸기",
        scene: SCENES.instant,
        body: [
          "**ALGORITHM=INSTANT**는 데이터 사전의 메타데이터만 바꿉니다. MySQL 8.4에서 컬럼 추가와 삭제는 INSTANT가 기본입니다. PostgreSQL도 비휘발성 DEFAULT로 컬럼을 추가할 때 값을 카탈로그에 두고 테이블을 다시 쓰지 않습니다.",
          "300만 행 테이블에 컬럼을 추가한 MySQL 8.4.13 실행에서 ALTER는 9ms 걸렸고 affected rows가 0이었습니다. 테이블의 행 버전 수가 0에서 1로 늘었습니다. 같은 변경을 PostgreSQL 17.12에서 DEFAULT 0으로 하자 4ms 걸렸고 relfilenode가 그대로였습니다.",
        ],
        note: {
          kind: "cost",
          text: "INSTANT는 일부 변경만 됩니다. 인덱스 추가는 ERROR 1845로 거부되고, 행 버전은 64개까지라 그 뒤의 INSTANT 컬럼 추가와 삭제는 거부됩니다. PostgreSQL에서 인덱스를 쓰기를 막지 않고 만들려면 어떻게 할까요?",
        },
      },
      {
        keyword: "CREATE INDEX CONCURRENTLY",
        title: "PostgreSQL에서 쓰기를 막지 않고 인덱스 만들기",
        scene: SCENES.concurrently,
        body: [
          "PostgreSQL의 일반 CREATE INDEX는 SHARE 잠금을 잡아 빌드가 끝날 때까지 쓰기를 막습니다. 300만 행 실행에서 UPDATE가 1030ms 기다렸습니다. **CREATE INDEX CONCURRENTLY**는 SHARE UPDATE EXCLUSIVE를 잡아 쓰기를 막지 않습니다.",
          "이 장면은 PostgreSQL 17.12 실행입니다. 빌드는 1721ms로 일반 빌드(1328ms)보다 오래 걸렸지만, 빌드 중 UPDATE는 54ms에 끝났습니다. 문서는 테이블을 두 번 읽고 인덱스를 쓰거나 바꿀 수 있는 기존 트랜잭션을 기다리므로 더 오래 걸린다고 설명합니다.",
        ],
        note: {
          kind: "cost",
          text: "트랜잭션 블록 안에서는 실행할 수 없고(25001), REPEATABLE READ 트랜잭션이 열려 있자 7704ms 기다렸습니다. 실패하면 INVALID 인덱스가 남아 쓰기 비용만 더하므로 지우고 다시 만듭니다. 그런데 컬럼 타입 변경처럼 테이블을 다시 써야 하는 변경은 어떻게 할까요?",
        },
      },
      {
        keyword: "그림자 테이블",
        title: "새 테이블에 복사해 바꿔치기",
        scene: SCENES.shadow,
        body: [
          "gh-ost와 pt-online-schema-change는 바뀐 구조로 **그림자 테이블**을 만들고, 행을 작은 묶음으로 복사하며, 그동안 생긴 변경을 따라 적용한 뒤 이름을 바꿔 교체합니다. pt-online-schema-change는 트리거로 변경을 옮기고, gh-ost는 트리거 대신 binlog를 읽고 [복제 지연](replication-lag)을 보며 속도를 조절합니다.",
          "이 장면은 100만 행 테이블에 pt-online-schema-change 3.7.2로 컬럼을 추가한 실행입니다. 도구는 3646ms에 끝났고, 200ms마다 보낸 UPDATE 17건이 모두 성공했으며 가장 느린 것이 264ms였습니다.",
        ],
        note: {
          kind: "cost",
          text: "트리거를 만들 때와 테이블을 바꿀 때 **메타데이터 잠금**이 필요합니다. 테이블을 읽은 트랜잭션을 열어 두고 시험용으로 도구에 lock_wait_timeout 2초, 트리거 생성 3회 시도(기본값은 60초, 10회)를 준 실행에서 도구는 트리거를 만들지 못하고 10538ms 뒤 종료 코드 12로 끝났으며, 원래 테이블은 바뀌지 않았습니다. 긴 트랜잭션은 어느 방법에서든 이 잠금 대기를 만듭니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "ALGORITHM=COPY",
        gloss:
          "MySQL creates a new table and copies every row into it. Writes are blocked while it copies.",
      },
      {
        term: "ALGORITHM=INPLACE",
        gloss:
          "MySQL alters the table in place without copying it. With LOCK=NONE, reads and writes go on meanwhile.",
      },
      {
        term: "ALGORITHM=INSTANT",
        gloss:
          "MySQL changes only metadata in the data dictionary. It is the default for adding and dropping columns in MySQL 8.4.",
      },
      {
        term: "CREATE INDEX CONCURRENTLY",
        gloss:
          "PostgreSQL builds an index without locking out writes. It scans the table twice and waits for existing transactions.",
      },
      {
        term: "Shadow table",
        gloss:
          "The table gh-ost and pt-online-schema-change create with the new structure, fill with copied rows and ongoing changes, and swap for the original.",
      },
      {
        term: "Metadata lock",
        gloss:
          "A lock that keeps a table's structure from changing while it is in use. Online DDL also takes an exclusive one briefly at the end.",
        slug: "metadata-lock",
      },
    ],
    chapters: [
      {
        keyword: "ALGORITHM=COPY",
        title: "Copy the whole table",
        scene: SCENES.copy,
        body: [
          "The simplest way is to create a table with the new structure and move every row into it. MySQL's **ALGORITHM=COPY** works this way and blocks other sessions' writes while it copies. Asked for LOCK=NONE as well, MySQL refuses, saying the COPY algorithm requires a lock.",
          "This scene is a MySQL 8.4.13 run that adds an index to a 3,000,000-row table with ALGORITHM=COPY. The ALTER took 6256 ms and reported 3000000 rows affected. One UPDATE sent 300 ms in waited 5958 ms and finished at the same moment as the ALTER.",
        ],
        note: {
          kind: "limit",
          text: "Writes stop for longer as the table grows. So does adding an index really need a copy of the whole table?",
        },
      },
      {
        keyword: "ALGORITHM=INPLACE",
        title: "Build the index in place, without a copy",
        scene: SCENES.inplace,
        body: [
          "**ALGORITHM=INPLACE** alters the table without copying it. Adding a secondary index can be done in place, and with LOCK=NONE reads and writes go on meanwhile.",
          "In a MySQL 8.4.13 run that added the same index with ALGORITHM=INPLACE, LOCK=NONE, the ALTER took 1252 ms and the table ID stayed the same. The UPDATE sent during the build finished in 17 ms.",
        ],
        note: {
          kind: "limit",
          text: "Not every change can be made in place. Changing a column's type is refused with ERROR 1846 Cannot change column type INPLACE and needs COPY. And a change that doesn't touch the data at all, could it cost even less?",
        },
      },
      {
        keyword: "ALGORITHM=INSTANT",
        title: "Change only the metadata",
        scene: SCENES.instant,
        body: [
          "**ALGORITHM=INSTANT** changes only metadata in the data dictionary. In MySQL 8.4, INSTANT is the default for adding and dropping columns. PostgreSQL likewise stores a non-volatile DEFAULT in the catalog and doesn't rewrite the table when it adds a column.",
          "In a MySQL 8.4.13 run that added a column to a 3,000,000-row table, the ALTER took 9 ms and reported 0 rows affected. The table's row version count went from 0 to 1. The same change on PostgreSQL 17.12 with DEFAULT 0 took 4 ms and kept the relfilenode.",
        ],
        note: {
          kind: "cost",
          text: "INSTANT covers only some changes. Adding an index is refused with ERROR 1845, and a table allows 64 row versions, after which INSTANT column adds and drops are refused. So how does PostgreSQL build an index without blocking writes?",
        },
      },
      {
        keyword: "CREATE INDEX CONCURRENTLY",
        title: "Build a PostgreSQL index without blocking writes",
        scene: SCENES.concurrently,
        body: [
          "A plain PostgreSQL CREATE INDEX takes a SHARE lock and blocks writes until the build ends; in the 3,000,000-row run an UPDATE waited 1030 ms. **CREATE INDEX CONCURRENTLY** takes SHARE UPDATE EXCLUSIVE instead, which doesn't block writes.",
          "This scene is a PostgreSQL 17.12 run. The build took 1721 ms, longer than the plain build (1328 ms), but the UPDATE during it finished in 54 ms. The docs explain that it scans the table twice and waits for existing transactions that could use or modify the index, so it takes longer.",
        ],
        note: {
          kind: "cost",
          text: "It can't run inside a transaction block (25001), and with a REPEATABLE READ transaction open it waited 7704 ms. A failed build leaves an INVALID index that only adds write cost, so drop it and build again. But what about changes that rewrite the table, such as a new column type?",
        },
      },
      {
        keyword: "Shadow table",
        title: "Copy into a new table and swap",
        scene: SCENES.shadow,
        body: [
          "gh-ost and pt-online-schema-change create a **shadow table** with the new structure, copy rows into it in small chunks, apply the changes made meanwhile, and swap it in by renaming. pt-online-schema-change carries changes over with triggers; gh-ost reads the binlog instead of using triggers and throttles on [replication lag](replication-lag).",
          "This scene is a pt-online-schema-change 3.7.2 run that adds a column to a 1,000,000-row table. The tool finished in 3646 ms, and all 17 UPDATEs sent every 200 ms succeeded, the slowest in 264 ms.",
        ],
        note: {
          kind: "cost",
          text: "Creating the triggers and swapping the tables need a **metadata lock**. In a run with a transaction left open after reading the table, and the tool given lock_wait_timeout=2 and 3 tries to create triggers for the test (the defaults are 60 seconds and 10 tries), the tool couldn't create its triggers and exited with code 12 after 10538 ms, leaving the original table unaltered. Long transactions cause these lock waits whichever method you use.",
        },
      },
    ],
  },
};
