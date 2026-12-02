import type { SimulationParams } from "@/entities/pattern/catalog/isolation-levels/simulation";
import type { StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/isolation-levels.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 research/verify/isolation-levels/results.tsv에 기록한 실제 실행을 재생합니다.

export interface StoryChapter {
  readonly title: string;
  /** The recorded history the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  dirtyRead: { db: "mysql", transactionIsolation: "READ UNCOMMITTED", anomaly: "dirty-read" },
  rereadChanges: {
    db: "postgresql",
    transactionIsolation: "READ COMMITTED",
    anomaly: "non-repeatable-read",
  },
  snapshot: { db: "postgresql", transactionIsolation: "REPEATABLE READ", anomaly: "phantom" },
  sameName: { db: "mysql", transactionIsolation: "REPEATABLE READ", anomaly: "lost-update" },
  serializable: { db: "postgresql", transactionIsolation: "SERIALIZABLE", anomaly: "write-skew" },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<Locale, readonly StoryChapter[]> = {
  ko: [
    {
      title: "커밋 전 값도 읽는 수준",
      scene: SCENES.dirtyRead,
      body: [
        "ANSI SQL-92는 네 격리 수준을 더티 리드(P1), 반복 불가능한 읽기(P2), 팬텀(P3) 세 현상이 일어나도 되는지로 정의했습니다.",
        "이 장면은 MySQL 8.4.13 READ UNCOMMITTED에서 관찰한 실행입니다. T2가 커밋되지 않은 T1의 11을 읽었고, T1이 롤백해 x는 10으로 남았습니다. PostgreSQL은 READ UNCOMMITTED를 READ COMMITTED처럼 처리해, 같은 이력에서 T2가 10을 읽었습니다.",
      ],
      note: {
        kind: "limit",
        text: "READ COMMITTED부터는 두 DB 모두 T2가 10을 읽었습니다. 같은 행을 다시 읽는 트랜잭션은 다른 문제를 만납니다.",
      },
    },
    {
      title: "READ COMMITTED: 다시 읽으면 값이 바뀐다",
      scene: SCENES.rereadChanges,
      body: [
        "PostgreSQL의 기본 수준은 READ COMMITTED입니다. 이 장면은 PostgreSQL 17.12 READ COMMITTED에서 관찰한 실행입니다.",
        "T1이 10을 읽고, T2가 11로 고쳐 커밋한 뒤, T1이 다시 읽자 11이었습니다. MySQL 8.4.13 READ COMMITTED에서도 같았습니다.",
      ],
      note: {
        kind: "limit",
        text: "한 트랜잭션 안에서 같은 행의 두 읽기가 다른 값을 봅니다.",
      },
    },
    {
      title: "REPEATABLE READ: 처음 본 것을 다시 본다",
      scene: SCENES.snapshot,
      body: [
        "표준은 일어나면 안 되는 현상만 정하므로, 더 강한 보장은 표준 위반이 아닙니다. PostgreSQL은 REPEATABLE READ에서 팬텀도 막습니다.",
        "이 장면은 PostgreSQL 17.12 REPEATABLE READ에서 관찰한 실행입니다. T1이 조건으로 2행을 읽고, T2가 맞는 행을 넣어 커밋한 뒤에도 T1은 다시 2행을 읽었습니다. MySQL 8.4.13 InnoDB REPEATABLE READ의 일반 SELECT도 2행이었고, 반복 불가능한 읽기 이력에서는 두 DB 모두 10을 다시 읽었습니다.",
        "InnoDB REPEATABLE READ의 일반 SELECT는 첫 읽기 때 만든 스냅샷을 읽습니다.",
      ],
      note: {
        kind: "limit",
        text: "갱신 손실과 쓰기 스큐는 표준 표에 없어, REPEATABLE READ라는 이름만으로는 막힌다고 볼 수 없습니다.",
      },
    },
    {
      title: "같은 이름, 다른 보장",
      scene: SCENES.sameName,
      body: [
        "MySQL InnoDB의 기본 수준은 REPEATABLE READ입니다. 이 장면은 둘 다 x를 읽고 읽은 값 + 1을 쓰는 이력을 MySQL 8.4.13 REPEATABLE READ에서 관찰한 실행입니다. T2는 T1의 커밋을 기다린 뒤 11을 썼고, 둘 다 커밋해 x는 11로 끝났습니다.",
        "같은 이력에서 PostgreSQL 17.12 REPEATABLE READ는 T2의 쓰기를 기다리게 한 뒤 40001 could not serialize access due to concurrent update로 되돌렸습니다. Hermitage도 PostgreSQL repeatable read를 스냅샷 격리로, InnoDB repeatable read를 갱신 손실을 막지 못하는 수준으로 분류합니다.",
      ],
      note: {
        kind: "limit",
        text: "쓰기 스큐는 두 DB 모두 SERIALIZABLE에서만 막았습니다.",
      },
    },
    {
      title: "SERIALIZABLE: 한쪽을 되돌리거나 기다리게 한다",
      scene: SCENES.serializable,
      body: [
        "이 장면은 둘 다 당직 인원을 읽고 각자 다른 의사를 당직에서 빼는 이력을 PostgreSQL 17.12 SERIALIZABLE에서 관찰한 실행입니다. 두 쓰기는 진행됐고, SSI가 T2의 COMMIT을 40001로 거부해 당직 한 명이 남았습니다.",
        "InnoDB SERIALIZABLE은 트랜잭션 안의 일반 SELECT도 공유 잠금으로 읽습니다. 실행 결과 다른 트랜잭션의 쓰기가 그 커밋까지 기다렸고, 읽은 뒤 쓰는 두 트랜잭션은 ERROR 1213 (40001) 교착 상태로 한쪽이 되돌려졌습니다.",
      ],
      note: {
        kind: "cost",
        text: "수준을 올리면 오류나 잠금 대기가 늘어 재시도 코드가 필요합니다. SQLSTATE 40001로 되돌려진 트랜잭션은 처음부터 다시 실행해야 합니다.",
      },
    },
  ],
  en: [
    {
      title: "A level that reads uncommitted values",
      scene: SCENES.dirtyRead,
      body: [
        "ANSI SQL-92 defined four isolation levels by whether three phenomena may happen: dirty read (P1), non-repeatable read (P2) and phantom (P3).",
        "This scene is a run observed on MySQL 8.4.13 at READ UNCOMMITTED. T2 read T1's uncommitted 11, then T1 rolled back and x stayed 10. PostgreSQL treats READ UNCOMMITTED as READ COMMITTED, and T2 read 10 in the same history.",
      ],
      note: {
        kind: "limit",
        text: "From READ COMMITTED up, T2 read 10 in both databases. A transaction that reads the same row twice runs into another problem.",
      },
    },
    {
      title: "READ COMMITTED: a second read sees a new value",
      scene: SCENES.rereadChanges,
      body: [
        "PostgreSQL's default level is READ COMMITTED. This scene is a run observed on PostgreSQL 17.12 at READ COMMITTED.",
        "T1 read 10, T2 changed it to 11 and committed, and T1's second read returned 11. MySQL 8.4.13 at READ COMMITTED gave the same.",
      ],
      note: {
        kind: "limit",
        text: "Two reads of the same row in one transaction see different values.",
      },
    },
    {
      title: "REPEATABLE READ: see again what you saw first",
      scene: SCENES.snapshot,
      body: [
        "The standard only names what must not happen, so a stronger guarantee doesn't break it. PostgreSQL prevents phantoms at REPEATABLE READ too.",
        "This scene is a run observed on PostgreSQL 17.12 at REPEATABLE READ. T1 read 2 rows by a condition, T2 inserted a matching row and committed, and T1 still read 2 rows. A plain SELECT at MySQL 8.4.13 InnoDB REPEATABLE READ also returned 2 rows, and in the non-repeatable read history both databases read 10 again.",
        "A plain SELECT at InnoDB REPEATABLE READ reads the snapshot taken at the first read.",
      ],
      note: {
        kind: "limit",
        text: "Lost updates and write skew are not in the standard's table, so the name REPEATABLE READ alone doesn't tell you they are prevented.",
      },
    },
    {
      title: "Same name, different guarantee",
      scene: SCENES.sameName,
      body: [
        "MySQL InnoDB's default level is REPEATABLE READ. This scene is a history where both read x and write the value read + 1, observed on MySQL 8.4.13 at REPEATABLE READ. T2 waited for T1's commit, then wrote 11; both committed and x ended at 11.",
        "In the same history PostgreSQL 17.12 at REPEATABLE READ made T2's write wait, then rolled it back with 40001 could not serialize access due to concurrent update. Hermitage also classifies PostgreSQL repeatable read as snapshot isolation and InnoDB repeatable read as a level that doesn't prevent lost updates.",
      ],
      note: {
        kind: "limit",
        text: "Both databases prevented write skew only at SERIALIZABLE.",
      },
    },
    {
      title: "SERIALIZABLE: roll one back or make it wait",
      scene: SCENES.serializable,
      body: [
        "This scene is a history where both count the doctors on call and each takes a different doctor off, observed on PostgreSQL 17.12 at SERIALIZABLE. Both writes went through, and SSI rejected T2's COMMIT with 40001, so one doctor stayed on call.",
        "InnoDB SERIALIZABLE reads even plain SELECTs in a transaction with shared locks. In the recorded runs the other transaction's write waited until that commit, and of two transactions that read and then write, one was rolled back with ERROR 1213 (40001), a deadlock.",
      ],
      note: {
        kind: "cost",
        text: "A higher level brings more errors or lock waits, so you need retry code. A transaction rolled back with SQLSTATE 40001 has to run again from the start.",
      },
    },
  ],
};
