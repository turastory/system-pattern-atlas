import type { Params } from "@/entities/pattern/catalog/deadlock/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/deadlock.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 research/verify/deadlock/results.tsv에 기록한 실제 실행을 재생합니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation loops. */
  readonly scene: Params;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  opposite: { db: "mysql", scenario: "opposite-order" },
  heavy: { db: "mysql", scenario: "heavy-closer" },
  postgres: { db: "postgresql", scenario: "opposite-order" },
  detectOff: { db: "mysql", scenario: "detect-off" },
  sameOrder: { db: "mysql", scenario: "same-order" },
} as const satisfies Record<string, Params>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "교착 상태",
        gloss: "두 트랜잭션이 서로가 쥔 잠금을 기다려 어느 쪽도 진행하지 못하는 상태입니다.",
      },
      {
        term: "순환 대기",
        gloss:
          "트랜잭션마다 다른 트랜잭션이 쥔 자원을 기다려 기다림이 고리를 이루는 상태입니다. Coffman 등이 든 교착의 네 조건 중 하나입니다.",
      },
      {
        term: "교착 감지",
        gloss:
          "InnoDB에서 기본으로 켜진 기능입니다. 순환을 찾으면 넣고 고치고 지운 행 수로 크기를 재 작은 트랜잭션을 되돌리려 합니다.",
      },
      {
        term: "deadlock_timeout",
        gloss:
          "PostgreSQL이 교착을 검사하기 전에 잠금을 기다리는 시간입니다. 기본 1초이고, 검사가 비싸서 기다릴 때마다 하지 않습니다.",
      },
      {
        term: "innodb_lock_wait_timeout",
        gloss:
          "InnoDB가 잠금을 기다리는 최대 시간입니다. 기본 50초이고, 지나면 ERROR 1205로 그 문장만 되돌립니다.",
      },
      {
        term: "잠금 순서",
        gloss:
          "모든 트랜잭션이 자원을 정한 선형 순서로만 잠그게 하는 방법입니다. 순환 대기가 생기지 않습니다.",
      },
    ],
    chapters: [
      {
        keyword: "교착 상태",
        title: "반대 순서로 잠그는 두 이체",
        scene: SCENES.opposite,
        body: [
          "T1은 계좌 1에서 2로, T2는 2에서 1로 10을 옮깁니다. 각자 첫 UPDATE로 잡은 행을 쥔 채 상대의 행을 기다립니다. Coffman 등은 1971년 논문에서 **교착 상태**의 조건을 네 가지로 정리했습니다. 자원을 독점하고, 가진 자원을 쥔 채 더 기다리고, 자원을 빼앗을 수 없고, 서로의 자원을 기다리는 **순환 대기**가 있으면 교착입니다.",
          "이 장면은 MySQL 8.4.13 InnoDB에서 관찰한 실행입니다. InnoDB는 순환을 바로 감지했고, 순환을 만든 T2가 기다림 없이 8ms 만에 ERROR 1213을 받았습니다. T2의 트랜잭션 전체가 되돌려졌고, T2가 이체를 처음부터 다시 실행해 커밋했습니다.",
        ],
        note: {
          kind: "cost",
          text: "교착 오류를 받은 쪽은 실패한 문장이 아니라 트랜잭션 전체를 다시 실행해야 합니다. 어떤 값을 쓸지 정한 읽기와 판단까지 다시 해야 하기 때문입니다. 그렇다면 두 트랜잭션 중 어느 쪽이 되돌려질까요?",
        },
      },
      {
        keyword: "교착 감지",
        title: "작은 쪽을 되돌리는 InnoDB",
        scene: SCENES.heavy,
        body: [
          "InnoDB의 **교착 감지**는 넣고 고치고 지운 행 수로 트랜잭션의 크기를 재고, 작은 쪽을 되돌리려 합니다. 이 장면은 T2의 첫 UPDATE가 계좌 2부터 5까지 4행을 고친 실행이고, MySQL 8.4.13 InnoDB에서 관찰했습니다.",
          "순환을 만든 쪽은 이번에도 T2였지만, 1행만 고친 T1이 ERROR 1213으로 되돌려졌습니다. T2는 계좌 1을 고쳐 커밋했고, T1이 이체를 다시 실행했습니다.",
        ],
        note: {
          kind: "cost",
          text: "어느 트랜잭션이든 교착으로 되돌려질 수 있습니다. MySQL 문서는 교착으로 되돌려진 트랜잭션을 언제든 다시 실행할 수 있게 애플리케이션을 작성하라고 합니다. 그렇다면 PostgreSQL은 순환을 언제 찾을까요?",
        },
      },
      {
        keyword: "deadlock_timeout",
        title: "기다린 뒤 검사하는 PostgreSQL",
        scene: SCENES.postgres,
        body: [
          "PostgreSQL은 **deadlock_timeout**만큼 기다린 뒤 순환을 검사합니다. 기본값은 1초이고, 검사가 비싸서 기다리기 시작할 때마다 하지 않습니다. 이 장면은 PostgreSQL 17.12에서 기본값 1초로 관찰한 실행입니다.",
          "T2가 기다리기 시작한 지 약 1초(1002ms) 뒤 40P01을 받았습니다. 그 뒤 T2의 SELECT는 25P02로 거부됐고, T2의 COMMIT은 오류 없이 ROLLBACK으로 끝났습니다.",
        ],
        note: {
          kind: "limit",
          text: "어느 쪽이 중단될지는 예측하기 어렵고 기대면 안 된다고 문서가 말합니다. 대기 시작 간격이 0.2초인 Go 검사에서는 먼저 기다린 T1이 중단됐습니다. 그렇다면 InnoDB에서 교착 감지를 끄면 어떻게 될까요?",
        },
      },
      {
        keyword: "innodb_lock_wait_timeout",
        title: "감지를 끄면 시간 초과로만 풀리는 교착",
        scene: SCENES.detectOff,
        body: [
          "InnoDB 교착 감지는 동시성이 높을 때 느려질 수 있어 innodb_deadlock_detect로 끌 수 있습니다. 그러면 대기는 **innodb_lock_wait_timeout**이 지나야 ERROR 1205로 끝납니다. 이 장면은 감지를 끄고 innodb_lock_wait_timeout을 기본 50초 대신 2초로 둔 MySQL 8.4.13 실행입니다.",
          "두 UPDATE가 각각 약 2초(2567ms, 2020ms) 뒤 1205를 받았습니다. 시간 초과는 그 문장만 되돌립니다. 오류를 무시하고 COMMIT하자 두 이체의 절반씩만 반영돼 합계가 500에서 480이 됐습니다.",
        ],
        note: {
          kind: "limit",
          text: "감지든 시간 초과든 이미 생긴 순환을 풀 뿐이고, 한 트랜잭션 이상이 실패합니다. 그렇다면 순환이 아예 생기지 않게 할 수는 없을까요?",
        },
      },
      {
        keyword: "잠금 순서",
        title: "같은 순서로 잠그기",
        scene: SCENES.sameOrder,
        body: [
          "Coffman 등의 논문은 자원에 선형 순서를 정해 그 순서로만 요청하게 하면 순환 대기가 생기지 않는다는 Havender의 방법을 소개합니다. PostgreSQL 문서는 일관된 **잠금 순서**를 가장 좋은 방어로 꼽고, MySQL 문서도 같은 순서로 다루면 트랜잭션이 줄을 서고 교착하지 않는다고 합니다.",
          "이 장면은 두 이체가 모두 id가 작은 계좌 1을 먼저 잠근 MySQL 8.4.13 실행입니다. T2는 오류 없이 약 7.5초 기다린 뒤 T1의 COMMIT 다음에 진행했습니다. 검증 실행에서 id 순으로 잠그는 이체 200건은 재시도 없이 끝났고, 호출 순서대로 잠그는 같은 이체는 재시도가 184번 필요했습니다.",
        ],
        note: {
          kind: "cost",
          text: "InnoDB에서 없는 행을 잠근 뒤 넣는 두 트랜잭션은 같은 순서로 실행해도 [갭 잠금](gap-lock)으로 교착합니다. 이런 예외가 있으므로 재시도 코드는 남깁니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Deadlock",
        gloss: "Two transactions each wait for a lock the other holds, so neither can go on.",
      },
      {
        term: "Circular wait",
        gloss:
          "Each transaction waits for a resource another one holds, and the waits close into a cycle. It is one of the four deadlock conditions Coffman and colleagues set out.",
      },
      {
        term: "Deadlock detection",
        gloss:
          "On by default in InnoDB. When it finds a cycle it tries to roll back the smaller transaction, sized by the rows it inserted, updated or deleted.",
      },
      {
        term: "deadlock_timeout",
        gloss:
          "How long PostgreSQL waits on a lock before it checks for a deadlock. The default is 1 second, and the check is too expensive to run on every wait.",
      },
      {
        term: "innodb_lock_wait_timeout",
        gloss:
          "How long InnoDB waits for a lock. The default is 50 seconds; when it passes, ERROR 1205 rolls back only that statement.",
      },
      {
        term: "Lock order",
        gloss:
          "Every transaction locks resources only in one agreed linear order, so circular wait can't arise.",
      },
    ],
    chapters: [
      {
        keyword: "Deadlock",
        title: "Two transfers that lock in opposite order",
        scene: SCENES.opposite,
        body: [
          "T1 moves 10 from account 1 to 2, T2 from 2 to 1. Each keeps the row its first UPDATE locked and waits for the other's. Coffman and colleagues set out four conditions for **deadlock** in a 1971 paper. Tasks claim resources exclusively, hold what they have while waiting for more, can't have resources taken away, and form a cycle in which each waits for another's resource, a **circular wait**.",
          "This scene is a run observed on MySQL 8.4.13 InnoDB. InnoDB found the cycle at once, and T2, which closed it, got ERROR 1213 after 8 ms with no wait. T2's whole transaction was rolled back, and T2 ran its transfer again from the start and committed.",
        ],
        note: {
          kind: "cost",
          text: "The side that gets the deadlock error runs the whole transaction again, not the failed statement. The reads and decisions that chose the values have to run again too. So which of the two transactions is rolled back?",
        },
      },
      {
        keyword: "Deadlock detection",
        title: "InnoDB rolls back the smaller side",
        scene: SCENES.heavy,
        body: [
          "InnoDB **deadlock detection** sizes a transaction by the rows it inserted, updated or deleted, and tries to roll back the smaller one. In this scene T2's first UPDATE changes 4 rows, accounts 2 to 5; it was observed on MySQL 8.4.13 InnoDB.",
          "T2 closed the cycle again, but T1, which had changed one row, was rolled back with ERROR 1213. T2 changed account 1 and committed, and T1 ran its transfer again.",
        ],
        note: {
          kind: "cost",
          text: "Any transaction can be rolled back by a deadlock. The MySQL docs say to write applications so they can always run a transaction again after a deadlock rolled it back. So when does PostgreSQL look for the cycle?",
        },
      },
      {
        keyword: "deadlock_timeout",
        title: "PostgreSQL waits, then checks",
        scene: SCENES.postgres,
        body: [
          "PostgreSQL waits **deadlock_timeout** before it checks for a cycle. The default is 1 second, and the check is expensive enough that it doesn't run every time a wait starts. This scene is a run observed on PostgreSQL 17.12 with the default of 1 second.",
          "T2 got 40P01 about 1 second (1002 ms) after it started waiting. T2's next SELECT was rejected with 25P02, and T2's COMMIT ended as ROLLBACK without an error.",
        ],
        note: {
          kind: "limit",
          text: "The docs say which transaction is aborted is difficult to predict and should not be relied upon. In the Go check, where the waits started 0.2 seconds apart, T1, which had waited first, was aborted. So what happens when deadlock detection is turned off on InnoDB?",
        },
      },
      {
        keyword: "innodb_lock_wait_timeout",
        title: "With detection off, only the timeout ends it",
        scene: SCENES.detectOff,
        body: [
          "InnoDB deadlock detection can slow down under high concurrency, so innodb_deadlock_detect can turn it off. A wait then ends only when **innodb_lock_wait_timeout** passes, with ERROR 1205. This scene is a MySQL 8.4.13 run with detection off and innodb_lock_wait_timeout at 2 seconds instead of the default 50.",
          "Both UPDATEs got 1205 after about 2 seconds (2567 ms, 2020 ms). A timeout rolls back only that statement. Committing despite the error applied half of each transfer, and the total fell from 500 to 480.",
        ],
        note: {
          kind: "limit",
          text: "Detection and timeouts only break a cycle that already formed, and at least one transaction fails. So can we keep the cycle from forming at all?",
        },
      },
      {
        keyword: "Lock order",
        title: "Lock in the same order",
        scene: SCENES.sameOrder,
        body: [
          "The Coffman paper describes Havender's approach: impose a linear order on resources and request them only in that order, and circular wait can't arise. The PostgreSQL docs call a consistent **lock order** the best defense, and the MySQL docs say transactions that keep the same order form queues and do not deadlock.",
          "This scene is a MySQL 8.4.13 run in which both transfers lock account 1, the lower id, first. T2 waited about 7.5 seconds without an error and went on after T1's COMMIT. In the check runs, 200 transfers locking by id finished without a retry, while the same transfers locking in call order needed 184 retries.",
        ],
        note: {
          kind: "cost",
          text: "On InnoDB, two transactions that lock a missing row and then insert it deadlock on [gap locks](gap-lock) even in the same order. Because of exceptions like this, keep the retry code.",
        },
      },
    ],
  },
};
