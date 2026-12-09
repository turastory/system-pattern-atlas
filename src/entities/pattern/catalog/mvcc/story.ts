import { DEFAULT_PARAMS, type SimulationParams } from "@/entities/pattern/catalog/mvcc/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/mvcc.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 simulation.ts의 모델이고("이 시뮬레이션에서"), 실제 서버 값은 research/verify/mvcc의 실행 결과입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The model run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const TICKS = 6;

const SCENES = {
  versions: { ...DEFAULT_PARAMS, ticks: TICKS, longTransaction: null },
  held: { ...DEFAULT_PARAMS, ticks: TICKS, longTransaction: { begin: 1, end: TICKS + 1 } },
  reused: { ...DEFAULT_PARAMS, ticks: TICKS, longTransaction: { begin: 1, end: 4 } },
  innodb: {
    ...DEFAULT_PARAMS,
    db: "mysql",
    ticks: TICKS,
    longTransaction: { begin: 1, end: 4 },
  },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "MVCC",
        gloss:
          "쓰기마다 데이터의 새 버전을 만들고, 늦게 도착한 읽기는 거부하는 대신 이전 버전을 읽게 하는 동시성 제어입니다.",
      },
      {
        term: "dead tuple",
        gloss: "PostgreSQL에서 더 새 버전이 생겼거나 지워져 VACUUM을 기다리는 이전 행 버전입니다.",
      },
      {
        term: "스냅샷",
        gloss:
          "트랜잭션이 어느 버전까지 볼지 정하는 기준입니다. REPEATABLE READ는 트랜잭션의 첫 읽기 때 잡은 스냅샷을 끝까지 씁니다.",
      },
      {
        term: "VACUUM",
        gloss:
          "PostgreSQL에서 UPDATE나 DELETE가 남긴 이전 행 버전의 공간을 회수하는 작업입니다. 회수한 공간은 같은 테이블 안에서 다시 씁니다.",
      },
      {
        term: "undo 로그",
        gloss:
          "InnoDB가 제자리에서 고친 행의 이전 값을 남기는 곳입니다. 오래된 읽기는 undo를 거슬러 이전 버전을 재구성합니다.",
      },
      {
        term: "purge",
        gloss: "필요로 하는 스냅샷이 없어진 InnoDB undo 로그를 버리는 작업입니다.",
      },
    ],
    chapters: [
      {
        keyword: "MVCC",
        title: "고칠 때마다 새 버전 쓰기",
        scene: SCENES.versions,
        body: [
          "**MVCC**는 쓰기마다 데이터의 새 버전을 만들고, 늦게 도착한 읽기는 거부하는 대신 이전 버전을 읽게 합니다. PostgreSQL 문서는 MVCC에서 읽기가 쓰기를 막지 않고 쓰기도 읽기를 막지 않는다고 설명합니다.",
          "PostgreSQL은 버전을 테이블 안에 둡니다. UPDATE는 이전 행 버전을 바로 지우지 않고, **VACUUM**이 그 공간을 회수합니다. 이 장면은 행 4개, 페이지당 튜플 4개인 모델에서 W가 틱마다 모든 행을 고치고 바로 커밋하며, __autovacuum__이 2틱마다 확인합니다. 오래 열린 트랜잭션은 없습니다. autovacuum이 **dead tuple**을 지운 칸에 다음 버전이 들어가, 이 시뮬레이션에서 테이블은 3페이지에서 멈췄습니다.",
        ],
        note: {
          kind: "limit",
          text: "PostgreSQL VACUUM은 아직 다른 트랜잭션에 보일 수 있는 행 버전을 지우지 않습니다. 그렇다면 트랜잭션 하나가 오래 열려 있으면 어떻게 될까요?",
        },
      },
      {
        keyword: "스냅샷",
        title: "열린 스냅샷이 막는 정리",
        scene: SCENES.held,
        body: [
          "이 장면에서는 L이 틱 1에 REPEATABLE READ **스냅샷**을 잡고 끝까지 커밋하지 않습니다. L은 계속 첫 값 a0을 읽고, autovacuum은 dead tuple을 하나도 지우지 못합니다. 이 시뮬레이션에서 테이블은 7페이지까지 늘었습니다.",
          "PostgreSQL 17.12에서 실행한 결과 행 하나를 세 번 고치자 같은 페이지에 튜플 네 개가 생겼습니다. 열린 REPEATABLE READ 트랜잭션은 첫 버전(10)을, 새 트랜잭션은 마지막 버전(13)을 읽었고, 그동안 VACUUM VERBOSE는 3 are dead but not yet removable을 보고했습니다. 커밋 뒤에는 세 튜플을 지웠습니다.",
        ],
        note: {
          kind: "limit",
          text: "커밋 뒤 VACUUM이 지워도 테이블은 줄지 않습니다. 그렇다면 지운 공간은 어떻게 쓰일까요?",
        },
      },
      {
        keyword: "VACUUM",
        title: "VACUUM 뒤에도 줄지 않는 테이블",
        scene: SCENES.reused,
        body: [
          "이 장면에서는 L이 틱 4에 커밋합니다. 커밋 뒤 autovacuum이 dead tuple 16개를 지웠지만 이 시뮬레이션에서 테이블은 5페이지 그대로이고, 이후 버전은 빈 칸을 다시 씁니다.",
          "PostgreSQL 17.12에서 실행한 결과 10,000행(173페이지) 테이블을 스냅샷이 열린 채 네 번 모두 고치자 863페이지가 됐습니다. 커밋 뒤 VACUUM이 40,000개를 지웠지만 863페이지 그대로였고, 같은 갱신을 다시 네 번 해도 늘지 않았습니다. 스냅샷 없이 매번 VACUUM한 대조 실행은 345페이지였습니다.",
          "일반 VACUUM이 운영체제에 공간을 돌려주는 것은 테이블 끝 페이지가 통째로 비고 배타 잠금을 쉽게 얻을 때뿐입니다.",
        ],
        note: {
          kind: "cost",
          text: "__VACUUM FULL__로 다시 써야 173페이지가 됐고, VACUUM FULL은 테이블에 ACCESS EXCLUSIVE 잠금을 잡습니다. 그렇다면 이전 값을 테이블 밖 undo 로그에 두는 InnoDB는 어떨까요?",
        },
      },
      {
        keyword: "undo 로그",
        title: "제자리에서 고치고 이전 값을 undo에 두기",
        scene: SCENES.innodb,
        body: [
          "InnoDB는 [클러스터드 인덱스](clustered-index)의 행을 제자리에서 고치고 이전 값은 **undo 로그**에 남깁니다. 이 장면은 3장과 같은 순서의 InnoDB 모델입니다. L이 열려 있는 동안 undo 레코드가 쌓이고, 이 시뮬레이션에서는 L이 커밋하자 **purge**가 바로 지웁니다. 테이블은 1페이지 그대로입니다.",
          "MySQL 8.4.13에서 실행한 결과 테이블 파일과 undo 테이블스페이스 크기가 그대로였습니다. 스냅샷이 열린 채 한 행을 10,000번 고치자 __History list length__가 24에서 10,003으로 늘었습니다. 커밋 1초 뒤 측정에서는 1,604였지만, 갱신 트랜잭션이 3개나 4개뿐인 다른 시나리오에서는 10초 동안 줄지 않았습니다. MySQL 문서는 purge가 주기적으로 돈다고만 적습니다.",
        ],
        note: {
          kind: "cost",
          text: "오래된 읽기가 비용을 냅니다. 그 행을 읽는 데 오래된 트랜잭션은 undo를 거슬러 새 트랜잭션보다 몇 배 오래 걸렸습니다. 이 실행의 7회 중앙값은 4.97ms와 0.73ms였고, 시간은 실행마다 다릅니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "MVCC",
        gloss:
          "Concurrency control in which each write produces a new version of the data, and a read that arrives too late reads an old version instead of being rejected.",
      },
      {
        term: "Dead tuple",
        gloss:
          "An old PostgreSQL row version, superseded or deleted, that waits for VACUUM to remove it.",
      },
      {
        term: "Snapshot",
        gloss:
          "What decides which versions a transaction can see. REPEATABLE READ keeps the snapshot taken at the transaction's first read until the end.",
      },
      {
        term: "VACUUM",
        gloss:
          "The PostgreSQL job that reclaims the space of old row versions left by UPDATE and DELETE. The space is reused inside the same table.",
      },
      {
        term: "Undo log",
        gloss:
          "Where InnoDB keeps the old values of a row it changed in place. An old read walks back through undo to rebuild an earlier version.",
      },
      {
        term: "Purge",
        gloss: "The InnoDB job that discards undo logs no snapshot needs any more.",
      },
    ],
    chapters: [
      {
        keyword: "MVCC",
        title: "Every update writes a new version",
        scene: SCENES.versions,
        body: [
          "Under **MVCC** each write produces a new version of the data, and a read that arrives too late reads an old version instead of being rejected. The PostgreSQL docs say that under MVCC reading never blocks writing and writing never blocks reading.",
          "PostgreSQL keeps versions inside the table. An UPDATE doesn't remove the old row version at once; **VACUUM** reclaims the space. In this scene's model, with 4 rows and 4 tuples per page, W updates every row each tick and commits at once, and __autovacuum__ checks every 2 ticks. No transaction stays open. Each old version is a **dead tuple**, and the next versions go into the slots autovacuum freed. In this simulation the table stops at 3 pages.",
        ],
        note: {
          kind: "limit",
          text: "PostgreSQL VACUUM doesn't remove row versions that other transactions may still see. So what happens when one transaction stays open for a long time?",
        },
      },
      {
        keyword: "Snapshot",
        title: "An open snapshot holds cleanup back",
        scene: SCENES.held,
        body: [
          "In this scene L takes a REPEATABLE READ **snapshot** at tick 1 and never commits. L keeps reading the first value, a0, and autovacuum can't remove a single dead tuple. In this simulation the table grows to 7 pages.",
          'In this run on PostgreSQL 17.12, three updates of one row left four tuples on the same page. The open REPEATABLE READ transaction read the first version (10) and a new transaction read the last (13), and meanwhile VACUUM VERBOSE reported "3 are dead but not yet removable". After the commit, VACUUM removed the three tuples.',
        ],
        note: {
          kind: "limit",
          text: "Even when VACUUM removes them after the commit, the table doesn't shrink. So what becomes of the space it freed?",
        },
      },
      {
        keyword: "VACUUM",
        title: "VACUUM reuses space but doesn't shrink the table",
        scene: SCENES.reused,
        body: [
          "In this scene L commits at tick 4. After the commit autovacuum removes 16 dead tuples, but in this simulation the table stays at 5 pages, and later versions reuse the free slots.",
          "In this run on PostgreSQL 17.12, updating every row of a 10,000-row table (173 pages) four times with a snapshot open grew it to 863 pages. After the commit, VACUUM removed 40,000 tuples but the table stayed at 863 pages, and four more full updates didn't grow it. A control run with no open snapshot and a VACUUM after every round ended at 345 pages.",
          "Plain VACUUM returns space to the operating system only when pages at the end of the table become entirely free and an exclusive lock is easy to get.",
        ],
        note: {
          kind: "cost",
          text: "Only __VACUUM FULL__, which rewrites the table, brought it back to 173 pages, and VACUUM FULL takes an ACCESS EXCLUSIVE lock on the table. So what about InnoDB, which keeps old values outside the table, in the undo log?",
        },
      },
      {
        keyword: "Undo log",
        title: "InnoDB updates in place and keeps old values in undo",
        scene: SCENES.innodb,
        body: [
          "InnoDB updates the row in the [clustered index](clustered-index) in place and leaves the old value in the **undo log**. This scene is the InnoDB model with the order of chapter 3. Undo records pile up while L is open, and in this simulation **purge** discards them as soon as L commits. The table stays at 1 page.",
          "In this run on MySQL 8.4.13, neither the table file nor the undo tablespaces grew. After 10,000 updates of one row with a snapshot open, the __History list length__ went from 24 to 10,003. One second after the commit it read 1,604, but in the other scenarios, with only three or four update transactions, it did not shrink within 10 seconds. The MySQL docs say only that purge runs on a periodic schedule.",
        ],
        note: {
          kind: "cost",
          text: "Old reads pay. Reading that row took the old transaction, which had to walk back through the undo log, several times as long as a new one. The medians of 7 reads in this run were 4.97 ms and 0.73 ms; timings vary from run to run.",
        },
      },
    ],
  },
};
