import type { SimulationParams } from "@/entities/pattern/catalog/two-phase-locking/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/two-phase-locking.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 simulation.ts의 모델이고("이 시뮬레이션에서"), 실제 서버 값은
// research/verify/two-phase-locking의 실행 결과입니다 (mysql:8.4.13, postgres:17.12).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The model run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  early: { policy: "early", scenario: "transfer", t1End: "commit" },
  basic: { policy: "basic", scenario: "transfer", t1End: "commit" },
  cascade: { policy: "basic", scenario: "transfer", t1End: "rollback" },
  strict: { policy: "strict", scenario: "transfer", t1End: "commit" },
  deadlock: { policy: "strict", scenario: "deadlock", t1End: "commit" },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "공유 잠금",
        gloss:
          "읽을 때 거는 S 잠금입니다. 공유 잠금끼리는 한 항목에 함께 걸리고, 배타 잠금과는 함께 걸리지 않습니다.",
      },
      {
        term: "2PL",
        gloss:
          "한 번 잠금을 푼 트랜잭션은 더 이상 잠금을 얻지 못하게 하는 규칙입니다. 잠금을 얻는 growing phase와 푸는 shrinking phase로 나뉩니다.",
      },
      {
        term: "연쇄 롤백",
        gloss:
          "커밋되지 않은 값을 읽은 트랜잭션이, 그 값을 쓴 트랜잭션이 롤백될 때 함께 롤백되는 일입니다.",
      },
      {
        term: "Strict 2PL",
        gloss:
          "트랜잭션의 잠금을 커밋이나 롤백 때 한꺼번에 푸는 2PL입니다. 대부분의 2PL 구현이 이 방식을 씁니다.",
      },
      {
        term: "교착 상태",
        gloss: "두 트랜잭션이 서로가 쥔 잠금을 기다려 어느 쪽도 진행하지 못하는 상태입니다.",
        slug: "deadlock",
      },
    ],
    chapters: [
      {
        keyword: "공유 잠금",
        title: "쓰고 바로 잠금 풀기",
        scene: SCENES.early,
        body: [
          "읽을 때는 **공유 잠금(S)**, 쓸 때는 __배타 잠금(X)__을 겁니다. 공유 잠금끼리는 함께 걸리고, 배타 잠금은 다른 잠금과 함께 걸리지 않습니다.",
          "이 장면은 잠금을 쓰자마자 푸는 모델입니다. T1이 x에서 y로 10을 옮기고, T2는 x와 y를 읽어 더합니다. T1이 x를 40으로 고치고 잠금을 풀자 T2가 x = 40, y = 50을 읽어, 이 시뮬레이션에서 합계 90을 봤습니다. T1과 T2를 어느 순서로 하나씩 실행해도 합계는 100입니다.",
        ],
        note: {
          kind: "limit",
          text: "잠금을 걸어도 푸는 시점이 자유로우면 두 트랜잭션의 연산 순서가 항목마다 엇갈립니다. 그렇다면 잠금을 푸기 시작한 뒤에는 새 잠금을 얻지 못하게 하면 어떨까요? 이 규칙이 **2단계 잠금(2PL)**입니다.",
        },
      },
      {
        keyword: "2PL",
        title: "잠금을 얻는 단계와 푸는 단계 나누기",
        scene: SCENES.basic,
        body: [
          "**2PL**에서는 한 번 잠금을 푼 트랜잭션이 어떤 항목에도 새 잠금을 얻지 못합니다. 트랜잭션은 잠금을 얻기만 하는 __growing phase__와 풀기만 하는 __shrinking phase__로 나뉩니다. Bernstein, Hadzilacos, Goodman의 책은 2PL로 만든 실행 기록이 모두 직렬 가능하다고 증명합니다.",
          "이 장면은 Basic 2PL입니다. T1은 y 잠금까지 얻은 뒤에 x와 y를 함께 풀고, 그동안 T2의 x 읽기는 기다립니다. 이 시뮬레이션에서 T2는 40과 60을 읽어 합계 100을 봤습니다.",
          "이름이 비슷한 [2단계 커밋](two-phase-commit)은 여러 참여자가 한 트랜잭션의 커밋 여부를 함께 정하는 프로토콜입니다. 2PL은 트랜잭션이 잠금을 얻고 푸는 순서에 대한 규칙입니다.",
        ],
        note: {
          kind: "limit",
          text: "Basic 2PL은 커밋 전에도 잠금을 풉니다. 그렇다면 T2가 읽은 값을 T1이 나중에 되돌리면 어떻게 될까요?",
        },
      },
      {
        keyword: "연쇄 롤백",
        title: "커밋 전에 푼 잠금이 부르는 연쇄 롤백",
        scene: SCENES.cascade,
        body: [
          "이 장면은 2장과 같은 순서에서 T1이 마지막에 ROLLBACK합니다. T2는 이미 커밋되지 않은 40과 60을 읽었으므로, 이 시뮬레이션에서 T2도 함께 롤백됩니다. 이것이 **연쇄 롤백**입니다.",
          "같은 책은 트랜잭션이 끝날 때까지 쓰기 잠금을 쥐면 실행이 strict가 되고, strict 실행은 복구 가능하며 연쇄 롤백을 피한다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "잠금을 일찍 풀면 커밋되지 않은 값이 다른 트랜잭션으로 새어 나갑니다. 그렇다면 잠금을 트랜잭션이 끝날 때까지 쥐면 어떨까요? 이 방식이 **Strict 2PL**입니다.",
        },
      },
      {
        keyword: "Strict 2PL",
        title: "커밋할 때 잠금을 한꺼번에 풀기",
        scene: SCENES.strict,
        body: [
          "**Strict 2PL**은 트랜잭션의 잠금을 커밋이나 롤백 때 한꺼번에 풉니다. 같은 책은 거의 모든 2PL 구현이 이 방식을 쓴다고 적습니다. 이 장면에서 T2는 T1의 COMMIT까지 기다린 뒤 40과 60을 읽었고, 이 시뮬레이션에서 4틱을 기다렸습니다.",
          "MySQL InnoDB의 SERIALIZABLE은 autocommit이 꺼져 있으면 일반 SELECT를 SELECT ... FOR SHARE로 바꾸고, 잠금은 커밋이나 롤백 때 풉니다. MySQL 8.4.13에서 실행한 결과 T1이 x를 읽자 x에 S 잠금이 잡혔고, x와 y를 고친 뒤에는 S와 X 레코드 잠금 4개를 쥐었습니다. T2의 SELECT SUM(v)는 T1이 커밋할 때까지 기다려 1,519ms 뒤 100을 받았습니다. 같은 순서를 REPEATABLE READ로 실행하면 T1의 읽기는 잠금을 잡지 않았고 T2의 합계는 기다리지 않았습니다.",
        ],
        note: {
          kind: "cost",
          text: "읽기도 쓰기를 막습니다. MySQL 8.4.13 SERIALIZABLE에서 T1이 읽기만 한 행을 T2가 UPDATE하자 T1의 COMMIT까지 1,516ms 기다렸습니다. 그렇다면 두 트랜잭션이 서로의 잠금을 기다리면 어떻게 될까요?",
        },
      },
      {
        keyword: "교착 상태",
        title: "서로의 공유 잠금을 기다리는 교착",
        scene: SCENES.deadlock,
        body: [
          "T1과 T2가 같은 행을 읽어 공유 잠금을 함께 쥔 뒤 둘 다 그 행을 고치려 하면, 서로의 공유 잠금 때문에 배타 잠금을 얻지 못합니다. 이것이 **교착 상태**입니다. 2PL 스케줄러는 대기 관계 그래프(waits-for graph)에서 사이클을 찾아 한 트랜잭션을 희생자로 롤백합니다.",
          "MySQL 8.4.13 SERIALIZABLE에서 실행한 결과 T2의 UPDATE가 ERROR 1213 (40001)을 받았고, 기다리던 T1의 UPDATE는 512ms 뒤 진행됐습니다. 한 번 실행한 결과라, 어느 쪽이 롤백되는지 일반 규칙으로 보면 안 됩니다. MySQL 문서는 InnoDB가 삽입, 수정, 삭제한 행 수로 잰 작은 트랜잭션을 고르려 한다고만 설명하고, 이 실행에서는 두 트랜잭션 모두 아직 고친 행이 없었습니다.",
        ],
        note: {
          kind: "cost",
          text: "롤백된 트랜잭션은 애플리케이션이 처음부터 다시 실행해야 합니다. PostgreSQL SERIALIZABLE은 이런 잠금 대신 SSI를 씁니다. PostgreSQL 17.12에서 T1이 SERIALIZABLE로 읽은 행을 T2가 UPDATE하자 1ms 만에 끝났습니다. T1의 읽기에는 아무도 막지 않는 SIReadLock이 잡혔습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Shared lock",
        gloss:
          "The S lock taken to read. Shared locks on an item coexist; a shared lock and an exclusive lock don't.",
      },
      {
        term: "2PL",
        gloss:
          "The rule that a transaction may not obtain any lock after it has released one. It splits each transaction into a growing phase and a shrinking phase.",
      },
      {
        term: "Cascading abort",
        gloss:
          "A transaction that read an uncommitted value has to abort when the transaction that wrote it aborts.",
      },
      {
        term: "Strict 2PL",
        gloss:
          "2PL that releases all of a transaction's locks together when it commits or aborts. Almost all implementations of 2PL use it.",
      },
      {
        term: "Deadlock",
        gloss: "Two transactions each wait for a lock the other holds, so neither can go on.",
        slug: "deadlock",
      },
    ],
    chapters: [
      {
        keyword: "Shared lock",
        title: "Release each lock right after use",
        scene: SCENES.early,
        body: [
          "A read takes a **shared lock (S)** and a write an __exclusive lock (X)__. Shared locks coexist; an exclusive lock coexists with no other lock.",
          "In this scene's model each lock is released as soon as it has been used. T1 moves 10 from x to y, and T2 reads x and y and adds them. T1 sets x to 40 and releases the lock, so T2 reads x = 40 and y = 50, and in this simulation sees a sum of 90. Run T1 and T2 one after the other in either order and the sum is 100.",
        ],
        note: {
          kind: "limit",
          text: "Locks that can be released at any time let two transactions' operations interleave in a different order on each item. So what if a transaction may not take a new lock once it has started releasing? That rule is **two-phase locking (2PL)**.",
        },
      },
      {
        keyword: "2PL",
        title: "A growing phase, then a shrinking phase",
        scene: SCENES.basic,
        body: [
          "Under **2PL** a transaction that has released a lock may not obtain any more locks, on any item. Each transaction splits into a __growing phase__ that only obtains locks and a __shrinking phase__ that only releases them. The book by Bernstein, Hadzilacos and Goodman proves that every 2PL history is serializable.",
          "This scene is Basic 2PL. T1 releases x and y together only after it has obtained the lock on y, and T2's read of x waits until then. In this simulation T2 reads 40 and 60 and sums 100.",
          "[Two-phase commit](two-phase-commit), despite the similar name, is a protocol in which several participants decide together whether one transaction commits. 2PL is a rule about when a transaction obtains and releases locks.",
        ],
        note: {
          kind: "limit",
          text: "Basic 2PL releases locks before the commit. So what happens when T1 later undoes the values T2 has read?",
        },
      },
      {
        keyword: "Cascading abort",
        title: "Locks released before commit cause cascading aborts",
        scene: SCENES.cascade,
        body: [
          "This scene runs chapter 2's order, but T1 ends with ROLLBACK. T2 has already read the uncommitted 40 and 60, so in this simulation T2 rolls back too. This is a **cascading abort**.",
          "The same book explains that holding write locks until a transaction ends makes the execution strict, and strict executions are recoverable and avoid cascading aborts.",
        ],
        note: {
          kind: "limit",
          text: "Releasing locks early lets uncommitted values leak to other transactions. So what if every lock is held until the transaction ends? That is **Strict 2PL**.",
        },
      },
      {
        keyword: "Strict 2PL",
        title: "Release every lock together at commit",
        scene: SCENES.strict,
        body: [
          "**Strict 2PL** releases all of a transaction's locks together when it commits or aborts. The same book says almost all implementations of 2PL use it. In this scene T2 waits for T1's COMMIT and then reads 40 and 60; in this simulation it waits 4 ticks.",
          "MySQL InnoDB SERIALIZABLE turns plain SELECTs into SELECT ... FOR SHARE when autocommit is off, and releases the locks at commit or rollback. In this run on MySQL 8.4.13, T1's read of x took an S lock on x, and after changing x and y T1 held four record locks, S and X on each row. T2's SELECT SUM(v) waited for T1's commit and returned 100 after 1,519 ms. The same order under REPEATABLE READ took no lock for T1's reads, and T2's sum didn't wait.",
        ],
        note: {
          kind: "cost",
          text: "Reads block writes. On MySQL 8.4.13 SERIALIZABLE, T2's UPDATE of a row T1 had only read waited 1,516 ms for T1's COMMIT. So what happens when two transactions wait for each other's locks?",
        },
      },
      {
        keyword: "Deadlock",
        title: "Each waits for the other's shared lock",
        scene: SCENES.deadlock,
        body: [
          "When T1 and T2 both read a row, holding shared locks on it together, and then both try to change it, neither can get the exclusive lock past the other's shared lock. This is a **deadlock**. A 2PL scheduler finds the cycle in the waits-for graph and rolls back one transaction, the victim.",
          "In this run on MySQL 8.4.13 SERIALIZABLE, T2's UPDATE failed with ERROR 1213 (40001), and T1's waiting UPDATE went ahead after 512 ms. That is one run, not a rule for which side is rolled back. The MySQL docs only say InnoDB tries to pick small transactions, sized by the rows inserted, updated or deleted, and in this run neither transaction had changed a row yet.",
        ],
        note: {
          kind: "cost",
          text: "The application has to run the rolled-back transaction again from the start. PostgreSQL SERIALIZABLE uses SSI instead of these locks. On PostgreSQL 17.12, T2's UPDATE of a row T1 had read under SERIALIZABLE finished in 1 ms. T1's read took an SIReadLock, which blocks nobody.",
        },
      },
    ],
  },
};
