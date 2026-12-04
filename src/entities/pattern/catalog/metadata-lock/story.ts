import type { Params } from "@/entities/pattern/catalog/metadata-lock/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/metadata-lock.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 research/verify/metadata-lock/results.tsv에 기록한 실제 실행을 재생합니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation loops. */
  readonly scene: Params;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  holder: { scenario: "mysql-queue", sessions: ["A", "B"] },
  queue: { scenario: "mysql-queue" },
  postgres: { scenario: "pg-queue" },
  timeout: { scenario: "mysql-timeout" },
  online: { scenario: "mysql-inplace-end" },
} as const satisfies Record<string, Params>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "메타데이터 잠금",
        gloss:
          "MySQL이 트랜잭션이 쓰는 테이블의 구조를 지키려고 잡는 잠금입니다. 트랜잭션이 끝날 때까지 놓지 않습니다.",
      },
      {
        term: "잠금 대기열",
        gloss:
          "같은 테이블의 잠금을 기다리는 요청의 줄입니다. 기다리는 배타 잠금 요청 뒤에 온 읽기와 쓰기도 그 뒤에서 기다립니다.",
      },
      {
        term: "ACCESS EXCLUSIVE",
        gloss:
          "PostgreSQL의 가장 강한 테이블 잠금 모드입니다. 대부분의 ALTER TABLE이 잡고, 일반 SELECT를 막는 유일한 모드입니다.",
      },
      {
        term: "lock_wait_timeout",
        gloss:
          "MySQL이 메타데이터 잠금을 기다리는 최대 초입니다. 기본값은 31536000초(1년)이고, 지나면 ERROR 1205로 끝납니다.",
      },
      {
        term: "lock_timeout",
        gloss:
          "PostgreSQL에서 잠금 하나를 기다리는 최대 시간입니다. 기본값 0은 끄는 값이고, 지나면 SQLSTATE 55P03으로 문장을 취소합니다.",
      },
      {
        term: "온라인 DDL",
        gloss: "테이블을 잠그지 않거나 짧게만 잠그고 구조를 바꾸는 방법입니다.",
        slug: "online-ddl",
      },
    ],
    chapters: [
      {
        keyword: "메타데이터 잠금",
        title: "트랜잭션이 끝날 때까지 테이블 구조를 쥐기",
        scene: SCENES.holder,
        body: [
          "MySQL은 트랜잭션이 쓰는 테이블에 **메타데이터 잠금**을 잡고, 트랜잭션이 끝날 때 놓습니다. 그동안 다른 세션의 DROP TABLE이나 ALTER TABLE은 기다립니다. 테이블 구조가 트랜잭션 도중에 바뀌지 않게 하려는 잠금입니다.",
          "이 장면은 MySQL 8.4.13에서 관찰한 실행입니다. A는 orders를 읽고 트랜잭션을 열어 두어 SHARED_READ 잠금을 쥐었습니다. B의 ALTER TABLE ... ALGORITHM=INSTANT는 EXCLUSIVE 잠금을 기다렸고, A가 COMMIT한 3초 직후에야 끝났습니다. B가 기다린 시간은 2726ms입니다.",
        ],
        note: {
          kind: "limit",
          text: "A는 아무 쿼리도 실행하지 않고 열려 있었을 뿐입니다. ALTER 하나만 기다린다면 큰 문제가 아닐 수도 있습니다. 그런데 그 뒤로 다른 쿼리가 오면 어떻게 될까요?",
        },
      },
      {
        keyword: "잠금 대기열",
        title: "기다리는 ALTER 뒤에 줄 서는 쿼리",
        scene: SCENES.queue,
        body: [
          "같은 실행에서 B 뒤에 온 C의 SELECT와 D의 UPDATE도 기다렸습니다. MySQL에서는 쓰기 잠금 요청이 읽기 잠금 요청보다 우선합니다. 대기 중인 EXCLUSIVE 요청이 있으면 뒤에 온 SHARED_READ와 SHARED_WRITE 요청은 **잠금 대기열**에서 그 뒤에 섭니다.",
          "performance_schema.metadata_locks에는 A의 SHARED_READ만 GRANTED였고, B의 EXCLUSIVE와 C, D의 요청은 PENDING이었습니다. 세 세션의 상태는 모두 Waiting for table metadata lock이었습니다. C는 2427ms, D는 2129ms를 기다렸고, 셋 다 A의 COMMIT이 끝나고 15ms 안에 끝났습니다.",
        ],
        note: {
          kind: "limit",
          text: "ALTER 자체는 메타데이터만 바꾸는 즉시 변경이었는데도 테이블의 모든 쿼리가 멈췄습니다. lock_wait_timeout의 기본값은 31536000초(1년)여서, A가 끝나지 않으면 이 줄도 풀리지 않습니다. PostgreSQL에서도 같은 일이 생길까요?",
        },
      },
      {
        keyword: "ACCESS EXCLUSIVE",
        title: "PostgreSQL의 ACCESS EXCLUSIVE 대기",
        scene: SCENES.postgres,
        body: [
          "PostgreSQL의 대부분의 ALTER TABLE은 **ACCESS EXCLUSIVE** 잠금을 잡습니다. 이 모드는 모든 잠금 모드와 충돌하고, 일반 SELECT를 막는 유일한 모드입니다. 잠금은 트랜잭션이 끝날 때까지 유지됩니다.",
          "이 장면은 PostgreSQL 17.12에서 관찰한 실행입니다. A의 AccessShareLock만 허용됐고, B의 AccessExclusiveLock, C의 AccessShareLock, D의 RowExclusiveLock은 허용되지 않은 채 기다렸습니다. pg_blocking_pids()는 B를 막는 세션으로 A를, C와 D를 막는 세션으로 B를 돌려줬습니다. B, C, D는 2110ms에서 2710ms를 기다렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "PostgreSQL의 lock_timeout도 기본값이 0이라 꺼져 있습니다. 두 데이터베이스 모두 DDL이 얼마든지 기다리고, 그동안 테이블이 멈춥니다. 그렇다면 DDL이 오래 기다리지 않게 하면 어떨까요?",
        },
      },
      {
        keyword: "lock_wait_timeout",
        title: "짧게 기다리고 물러나기",
        scene: SCENES.timeout,
        body: [
          "DDL을 실행하는 세션에만 **lock_wait_timeout**을 짧게 둡니다. 이 장면은 B에 2초를 둔 MySQL 8.4.13 실행입니다. B는 2004ms 뒤 ERROR 1205 Lock wait timeout exceeded로 끝났고, 줄 서 있던 C와 D는 그 직후 끝났습니다. A는 아직 열려 있었습니다.",
          "PostgreSQL에서는 **lock_timeout**을 씁니다. B에 '2s'를 둔 PostgreSQL 17.12 실행에서 B는 2004ms 뒤 SQLSTATE 55P03 canceling statement due to lock timeout을 받았고, C와 D가 이어서 끝났습니다. PostgreSQL 문서는 모든 세션에 적용되므로 postgresql.conf에 두지 말라고 합니다.",
        ],
        note: {
          kind: "cost",
          text: "물러난 ALTER는 적용되지 않았으므로 다시 실행해야 합니다. GitLab의 마이그레이션 헬퍼는 짧은 lock_timeout으로 재시도하다가 50번째 뒤에는 lock_timeout 없이 실행합니다. 그런데 잠금을 짧게 잡는 온라인 DDL이라면 이 대기를 피할 수 있을까요?",
        },
      },
      {
        keyword: "온라인 DDL",
        title: "온라인 DDL도 끝에서 기다리기",
        scene: SCENES.online,
        body: [
          "**온라인 DDL**은 작업 대부분을 공유 잠금으로 하고, 끝에 배타적 메타데이터 잠금을 잠깐 잡습니다. 변경에 따라 시작에도 잡습니다. 이 장면은 300만 행 테이블에 ALGORITHM=INPLACE, LOCK=NONE으로 인덱스를 만든 MySQL 8.4.13 실행입니다. 빌드 중 D의 UPDATE는 3ms에 끝났습니다.",
          "빌드 중에 A가 테이블을 읽고 트랜잭션을 열어 두었습니다. B는 약 1.3초에 빌드를 마치고 마지막 배타 잠금을 기다렸고, A가 COMMIT한 12초 직후에 끝났습니다. 그 사이에 온 C의 SELECT도 10427ms 기다렸습니다. 이때 막는 세션은 performance_schema.metadata_locks에서 GRANTED 잠금을 쥔 세션이고, PostgreSQL에서는 pg_blocking_pids()로 찾습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Metadata lock",
        gloss:
          "A lock MySQL takes on the tables a transaction uses, to keep their structure from changing. It isn't released until the transaction ends.",
      },
      {
        term: "Lock queue",
        gloss:
          "The line of requests waiting for locks on the same table. Reads and writes that arrive after a waiting exclusive request wait behind it.",
      },
      {
        term: "ACCESS EXCLUSIVE",
        gloss:
          "PostgreSQL's strongest table lock mode. Most ALTER TABLE forms take it, and it is the only mode that blocks a plain SELECT.",
      },
      {
        term: "lock_wait_timeout",
        gloss:
          "The most seconds MySQL waits for a metadata lock. The default is 31536000 seconds (one year); when it passes, the statement ends with ERROR 1205.",
      },
      {
        term: "lock_timeout",
        gloss:
          "The longest PostgreSQL waits for any one lock. The default, 0, turns it off; when it passes, the statement is cancelled with SQLSTATE 55P03.",
      },
      {
        term: "Online DDL",
        gloss:
          "Changing a table's schema while reads and writes go on, holding exclusive locks only briefly or not at all.",
        slug: "online-ddl",
      },
    ],
    chapters: [
      {
        keyword: "Metadata lock",
        title: "A transaction holds the table's structure until it ends",
        scene: SCENES.holder,
        body: [
          "MySQL takes a **metadata lock** on each table a transaction uses and releases it when the transaction ends. Until then, another session's DROP TABLE or ALTER TABLE waits. The lock keeps a table's structure from changing under a transaction.",
          "This scene is a run observed on MySQL 8.4.13. A read orders and left its transaction open, holding a SHARED_READ lock. B's ALTER TABLE ... ALGORITHM=INSTANT waited for its EXCLUSIVE lock and finished only just after A committed at 3 seconds. B waited 2726 ms.",
        ],
        note: {
          kind: "limit",
          text: "A ran no query; it was only open. If the ALTER alone waited, that might not matter much. But what happens to the queries that come after it?",
        },
      },
      {
        keyword: "Lock queue",
        title: "Queries queue behind the waiting ALTER",
        scene: SCENES.queue,
        body: [
          "In the same run, C's SELECT and D's UPDATE, which came after B, waited too. In MySQL, write lock requests have priority over read lock requests. While an EXCLUSIVE request waits, later SHARED_READ and SHARED_WRITE requests take their place behind it in the **lock queue**.",
          "performance_schema.metadata_locks showed only A's SHARED_READ as GRANTED, and B's EXCLUSIVE and the requests of C and D as PENDING. All three sessions showed the state Waiting for table metadata lock. C waited 2427 ms and D 2129 ms, and all three finished within 15 ms after A's COMMIT returned.",
        ],
        note: {
          kind: "limit",
          text: "The ALTER itself was an instant, metadata-only change, yet every query on the table stopped. lock_wait_timeout defaults to 31536000 seconds (one year), so if A never ends, neither does the queue. Does the same happen on PostgreSQL?",
        },
      },
      {
        keyword: "ACCESS EXCLUSIVE",
        title: "PostgreSQL waits on ACCESS EXCLUSIVE",
        scene: SCENES.postgres,
        body: [
          "Most forms of ALTER TABLE in PostgreSQL take an **ACCESS EXCLUSIVE** lock. It conflicts with every lock mode and is the only mode that blocks a plain SELECT. Locks are held until the transaction ends.",
          "This scene is a run observed on PostgreSQL 17.12. Only A's AccessShareLock was granted; B's AccessExclusiveLock, C's AccessShareLock and D's RowExclusiveLock waited ungranted. pg_blocking_pids() returned A as the session blocking B, and B as the session blocking C and D. B, C and D waited between 2110 and 2710 ms.",
        ],
        note: {
          kind: "limit",
          text: "PostgreSQL's lock_timeout also defaults to 0, which turns it off. On both databases the DDL waits as long as it takes, and the table stops meanwhile. So what if the DDL didn't wait long?",
        },
      },
      {
        keyword: "lock_wait_timeout",
        title: "Wait briefly, then give up",
        scene: SCENES.timeout,
        body: [
          "Set a short **lock_wait_timeout** for the session that runs the DDL only. This scene is a MySQL 8.4.13 run with 2 seconds for B. B ended after 2004 ms with ERROR 1205 Lock wait timeout exceeded, and C and D, which had queued, finished right after. A was still open.",
          "PostgreSQL uses **lock_timeout**. In a PostgreSQL 17.12 run with '2s' for B, B got SQLSTATE 55P03 canceling statement due to lock timeout after 2004 ms, and C and D finished next. The PostgreSQL docs advise against setting it in postgresql.conf, because it would affect all sessions.",
        ],
        note: {
          kind: "cost",
          text: "The ALTER that gave up was not applied, so it has to run again. GitLab's migration helper retries with a short lock_timeout and, after the 50th retry, runs without one. Could online DDL, which locks only briefly, avoid this wait?",
        },
      },
      {
        keyword: "Online DDL",
        title: "Online DDL waits at the end too",
        scene: SCENES.online,
        body: [
          "**Online DDL** does most of its work under a shared lock and takes an exclusive metadata lock briefly at the end. Depending on the change, it takes one at the start too. This scene is a MySQL 8.4.13 run that builds an index on a 3,000,000-row table with ALGORITHM=INPLACE, LOCK=NONE. D's UPDATE during the build finished in 3 ms.",
          "During the build, A read the table and left its transaction open. B finished the build at about 1.3 s and waited for the final exclusive lock, ending just after A committed at 12 seconds. C's SELECT, which came meanwhile, waited 10427 ms. The session in the way is the one holding a GRANTED lock in performance_schema.metadata_locks; on PostgreSQL, pg_blocking_pids() finds it.",
        ],
      },
    ],
  },
};
