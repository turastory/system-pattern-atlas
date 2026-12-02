import type { Params } from "@/entities/pattern/catalog/deadlock/simulation";
import type { StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/deadlock.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 research/verify/deadlock/results.tsv에 기록한 실제 실행을 재생합니다.

export interface StoryChapter {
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

export const STORY: Record<Locale, readonly StoryChapter[]> = {
  ko: [
    {
      title: "반대 순서로 잠그는 두 이체",
      scene: SCENES.opposite,
      body: [
        "T1은 계좌 1에서 2로, T2는 2에서 1로 10을 옮깁니다. 각자 첫 UPDATE로 잡은 행을 쥔 채 상대의 행을 기다립니다. Coffman 등은 1971년 논문에서 교착의 조건을 네 가지로 정리했습니다. 자원을 독점하고, 가진 자원을 쥔 채 더 기다리고, 자원을 빼앗을 수 없고, 서로의 자원을 기다리는 순환이 있으면 교착입니다.",
        "이 장면은 MySQL 8.4.13 InnoDB에서 관찰한 실행입니다. InnoDB는 순환을 바로 감지했고, 순환을 만든 T2가 기다림 없이 8ms 만에 ERROR 1213을 받았습니다. T2의 트랜잭션 전체가 되돌려졌고, T2가 이체를 처음부터 다시 실행해 커밋했습니다.",
      ],
      note: {
        kind: "cost",
        text: "교착 오류를 받은 쪽은 실패한 문장이 아니라 트랜잭션 전체를 다시 실행해야 합니다. 어떤 값을 쓸지 정한 읽기와 판단까지 다시 해야 하기 때문입니다.",
      },
    },
    {
      title: "InnoDB는 작은 쪽을 되돌린다",
      scene: SCENES.heavy,
      body: [
        "InnoDB는 넣고 고치고 지운 행 수로 트랜잭션의 크기를 재고, 작은 쪽을 되돌리려 합니다. 이 장면은 T2의 첫 UPDATE가 계좌 2부터 5까지 4행을 고친 실행이고, MySQL 8.4.13 InnoDB에서 관찰했습니다.",
        "순환을 만든 쪽은 이번에도 T2였지만, 1행만 고친 T1이 ERROR 1213으로 되돌려졌습니다. T2는 계좌 1을 고쳐 커밋했고, T1이 이체를 다시 실행했습니다.",
      ],
      note: {
        kind: "cost",
        text: "어느 트랜잭션이든 교착으로 되돌려질 수 있습니다. MySQL 문서는 교착으로 되돌려진 트랜잭션을 언제든 다시 실행할 수 있게 애플리케이션을 작성하라고 합니다.",
      },
    },
    {
      title: "PostgreSQL은 기다린 뒤 검사한다",
      scene: SCENES.postgres,
      body: [
        "PostgreSQL은 deadlock_timeout만큼 기다린 뒤 순환을 검사합니다. 기본값은 1초이고, 검사가 비싸서 기다리기 시작할 때마다 하지 않습니다. 이 장면은 PostgreSQL 17.12에서 기본값 1초로 관찰한 실행입니다.",
        "T2가 기다리기 시작한 지 약 1초(1002ms) 뒤 40P01을 받았습니다. 그 뒤 T2의 SELECT는 25P02로 거부됐고, T2의 COMMIT은 오류 없이 ROLLBACK으로 끝났습니다.",
      ],
      note: {
        kind: "limit",
        text: "어느 쪽이 중단될지는 예측하기 어렵고 기대면 안 된다고 문서가 말합니다. 대기 시작 간격이 0.2초인 Go 검사에서는 먼저 기다린 T1이 중단됐습니다.",
      },
    },
    {
      title: "감지를 끄면 시간 초과로만 풀린다",
      scene: SCENES.detectOff,
      body: [
        "InnoDB 교착 감지는 동시성이 높을 때 느려질 수 있어 innodb_deadlock_detect로 끌 수 있습니다. 그러면 대기는 innodb_lock_wait_timeout이 지나야 ERROR 1205로 끝납니다. 이 장면은 감지를 끄고 innodb_lock_wait_timeout을 기본 50초 대신 2초로 둔 MySQL 8.4.13 실행입니다.",
        "두 UPDATE가 각각 약 2초(2567ms, 2020ms) 뒤 1205를 받았습니다. 시간 초과는 그 문장만 되돌립니다. 오류를 무시하고 COMMIT하자 두 이체의 절반씩만 반영돼 합계가 500에서 480이 됐습니다.",
      ],
      note: {
        kind: "limit",
        text: "감지든 시간 초과든 이미 생긴 순환을 풀 뿐이고, 한 트랜잭션 이상이 실패합니다.",
      },
    },
    {
      title: "같은 순서로 잠근다",
      scene: SCENES.sameOrder,
      body: [
        "Coffman 등의 논문은 자원에 선형 순서를 정해 그 순서로만 요청하게 하면 순환 대기가 생기지 않는다는 Havender의 방법을 소개합니다. PostgreSQL 문서는 일관된 잠금 순서를 가장 좋은 방어로 꼽고, MySQL 문서도 같은 순서로 다루면 트랜잭션이 줄을 서고 교착하지 않는다고 합니다.",
        "이 장면은 두 이체가 모두 id가 작은 계좌 1을 먼저 잠근 MySQL 8.4.13 실행입니다. T2는 오류 없이 약 7.5초 기다린 뒤 T1의 COMMIT 다음에 진행했습니다. 검증 실행에서 id 순으로 잠그는 이체 200건은 재시도 없이 끝났고, 호출 순서대로 잠그는 같은 이체는 재시도가 184번 필요했습니다.",
      ],
      note: {
        kind: "cost",
        text: "InnoDB에서 없는 행을 잠근 뒤 넣는 두 트랜잭션은 같은 순서로 실행해도 갭 잠금으로 교착합니다. 이런 예외가 있으므로 재시도 코드는 남깁니다.",
      },
    },
  ],
  en: [
    {
      title: "Two transfers that lock in opposite order",
      scene: SCENES.opposite,
      body: [
        "T1 moves 10 from account 1 to 2, T2 from 2 to 1. Each keeps the row its first UPDATE locked and waits for the other's. Coffman and colleagues set out four conditions for deadlock in a 1971 paper. Tasks claim resources exclusively, hold what they have while waiting for more, can't have resources taken away, and form a cycle in which each waits for another's resource.",
        "This scene is a run observed on MySQL 8.4.13 InnoDB. InnoDB found the cycle at once, and T2, which closed it, got ERROR 1213 after 8 ms with no wait. T2's whole transaction was rolled back, and T2 ran its transfer again from the start and committed.",
      ],
      note: {
        kind: "cost",
        text: "The side that gets the deadlock error runs the whole transaction again, not the failed statement. The reads and decisions that chose the values have to run again too.",
      },
    },
    {
      title: "InnoDB rolls back the smaller side",
      scene: SCENES.heavy,
      body: [
        "InnoDB sizes a transaction by the rows it inserted, updated or deleted, and tries to roll back the smaller one. In this scene T2's first UPDATE changes 4 rows, accounts 2 to 5; it was observed on MySQL 8.4.13 InnoDB.",
        "T2 closed the cycle again, but T1, which had changed one row, was rolled back with ERROR 1213. T2 changed account 1 and committed, and T1 ran its transfer again.",
      ],
      note: {
        kind: "cost",
        text: "Any transaction can be rolled back by a deadlock. The MySQL docs say to write applications so they can always run a transaction again after a deadlock rolled it back.",
      },
    },
    {
      title: "PostgreSQL waits, then checks",
      scene: SCENES.postgres,
      body: [
        "PostgreSQL waits deadlock_timeout before it checks for a cycle. The default is 1 second, and the check is expensive enough that it doesn't run every time a wait starts. This scene is a run observed on PostgreSQL 17.12 with the default of 1 second.",
        "T2 got 40P01 about 1 second (1002 ms) after it started waiting. T2's next SELECT was rejected with 25P02, and T2's COMMIT ended as ROLLBACK without an error.",
      ],
      note: {
        kind: "limit",
        text: "The docs say which transaction is aborted is difficult to predict and should not be relied upon. In the Go check, where the waits started 0.2 seconds apart, T1, which had waited first, was aborted.",
      },
    },
    {
      title: "With detection off, only the timeout ends it",
      scene: SCENES.detectOff,
      body: [
        "InnoDB deadlock detection can slow down under high concurrency, so innodb_deadlock_detect can turn it off. A wait then ends only when innodb_lock_wait_timeout passes, with ERROR 1205. This scene is a MySQL 8.4.13 run with detection off and innodb_lock_wait_timeout at 2 seconds instead of the default 50.",
        "Both UPDATEs got 1205 after about 2 seconds (2567 ms, 2020 ms). A timeout rolls back only that statement. Committing despite the error applied half of each transfer, and the total fell from 500 to 480.",
      ],
      note: {
        kind: "limit",
        text: "Detection and timeouts only break a cycle that already formed, and at least one transaction fails.",
      },
    },
    {
      title: "Lock in the same order",
      scene: SCENES.sameOrder,
      body: [
        "The Coffman paper describes Havender's approach: impose a linear order on resources and request them only in that order, and circular wait can't arise. The PostgreSQL docs call a consistent lock order the best defense, and the MySQL docs say transactions that keep the same order form queues and do not deadlock.",
        "This scene is a MySQL 8.4.13 run in which both transfers lock account 1, the lower id, first. T2 waited about 7.5 seconds without an error and went on after T1's COMMIT. In the check runs, 200 transfers locking by id finished without a retry, while the same transfers locking in call order needed 184 retries.",
      ],
      note: {
        kind: "cost",
        text: "On InnoDB, two transactions that lock a missing row and then insert it deadlock on gap locks even in the same order. Because of exceptions like this, keep the retry code.",
      },
    },
  ],
};
