import { DEFAULT_PARAMS, type SimulationParams } from "@/entities/pattern/catalog/saga/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/saga.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  completed: { ...DEFAULT_PARAMS, failAt: "none" },
  restore: { ...DEFAULT_PARAMS, compensation: "restore-snapshot" },
  semantic: DEFAULT_PARAMS,
  lock: { ...DEFAULT_PARAMS, countermeasure: "semantic-lock" },
  pivot: { ...DEFAULT_PARAMS, failAt: "approveOrder" },
  replyLost: { ...DEFAULT_PARAMS, isCompensationReplyLost: true },
  choreography: { ...DEFAULT_PARAMS, coordination: "choreography" },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "사가",
        gloss:
          "여러 서비스에 걸친 업무를 단계마다 로컬 트랜잭션으로 커밋하고, 실패하면 앞 단계를 보상으로 되돌립니다.",
      },
      {
        term: "보상 트랜잭션",
        gloss: "이미 커밋한 단계의 효과를 업무상 상쇄하는 트랜잭션입니다.",
        slug: "compensating-transaction",
      },
      {
        term: "semantic lock",
        gloss:
          "진행 중인 사가의 레코드에 PENDING 같은 상태를 표시해, 다른 요청이 중간 상태임을 알게 합니다.",
      },
      {
        term: "피벗",
        gloss:
          "되돌릴 수 없는 지점이 되는 단계입니다. 그 뒤 단계는 보상 없이 재시도로 끝까지 갑니다.",
      },
      {
        term: "멱등성",
        gloss: "같은 명령을 여러 번 받아도 한 번 받은 것과 결과가 같은 성질입니다.",
      },
      {
        term: "코레오그래피",
        gloss: "조정 서비스 없이 서비스마다 도메인 이벤트를 내고 다음 서비스가 받아 이어 갑니다.",
      },
      {
        term: "오케스트레이션",
        gloss: "오케스트레이터가 사가 상태를 저장하고 단계마다 명령을 보내며 보상을 맡습니다.",
      },
    ],
    chapters: [
      {
        keyword: "사가",
        title: "단계마다 따로 커밋하기",
        scene: SCENES.completed,
        body: [
          "주문 하나가 주문, 재고, 결제, 배송 서비스를 거칩니다. 서비스마다 DB를 따로 두면 로컬 ACID 트랜잭션 하나로 묶을 수 없습니다. microservices.io는 이 상황에서 [2PC](two-phase-commit)를 선택지에서 빼고 **사가**를 씁니다.",
          "각 단계는 자기 DB에 커밋하고 다음 단계를 메시지로 시작합니다. 커밋하는 즉시 잠금을 풀므로 긴 작업이 잠금을 오래 쥐지 않습니다. 이 장면에서는 오케스트레이터가 createOrder, reserveStock, chargePayment, shipOrder, approveOrder를 차례로 보내고 응답을 받습니다.",
        ],
        note: {
          kind: "limit",
          text: "뒤 단계가 거절하면 앞 단계들은 이미 커밋돼 있습니다. 그렇다면 이미 커밋한 단계는 어떻게 되돌릴까요?",
        },
      },
      {
        keyword: "보상 트랜잭션",
        title: "보상으로 이전 값을 되쓰기",
        scene: SCENES.restore,
        body: [
          "Garcia-Molina와 Salem의 1987년 논문은 각 단계 Ti에 **보상 트랜잭션** Ci를 두고, T1...Tn 전체가 실행되거나 T1...Tj 뒤에 Cj...C1이 실행되도록 보장합니다. 이 장면에서 shipOrder가 거절하면 refundPayment, releaseStock, rejectOrder가 역순으로 실행됩니다.",
          "이 장면의 releaseStock은 예약 전에 읽은 재고 2를 되씁니다. 이 시뮬레이션에서 그 사이 다른 주문이 잡은 1개가 재고에서 사라집니다.",
        ],
        note: {
          kind: "limit",
          text: "이전 값을 되쓰면 그 사이 다른 트랜잭션이 바꾼 값까지 지웁니다. 그렇다면 값을 되쓰는 대신 업무상 반대 동작을 실행하면 어떨까요?",
        },
      },
      {
        keyword: "보상 트랜잭션",
        title: "업무상 반대 동작으로 되돌리기",
        scene: SCENES.semantic,
        body: [
          "재고 예약은 해제로, 결제는 환불로 상쇄합니다. 논문의 좌석 예약 보상은 예약 수를 하나 뺍니다. 예약 당시의 좌석 수를 저장했다가 되쓰지 않는 이유는 그 사이 다른 트랜잭션이 좌석 수를 바꿨을 수 있어서입니다. 논문은 보상이 의미상 되돌릴 뿐, Ti가 시작될 때의 DB 상태로 돌려놓는다는 보장은 없다고 적습니다.",
          "이 시뮬레이션에서 releaseStock은 재고에 1을 더하고, 다른 주문의 1개는 그대로 남습니다.",
        ],
        note: {
          kind: "limit",
          text: "사가는 단계마다 커밋하므로 다른 요청이 중간 상태를 봅니다. 논문도 다른 트랜잭션이 부분 실행의 효과를 볼 수 있고, 보상할 때 그 트랜잭션에 알리지 않는다고 적습니다. 이 시뮬레이션에서 결제 뒤에 읽은 쪽은 PLACED 주문을 보지만 주문은 REJECTED로 끝납니다. 그렇다면 읽는 쪽이 아직 진행 중인 주문을 알아보게 하면 어떨까요?",
        },
      },
      {
        keyword: "semantic lock",
        title: "PENDING으로 표시하기",
        scene: SCENES.lock,
        body: [
          "Azure 문서는 [갱신 손실](lost-update), [더티 리드](dirty-read), 반복 불가능 읽기를 사가의 이상 현상으로 들고, 대응책으로 **semantic lock**, commutative updates, pessimistic view, reread values, version files를 듭니다. pessimistic view는 갱신을 재시도 가능 단계로 옮겨 더티 리드를 없앱니다.",
          "Richardson의 예제는 주문을 PENDING으로 만들어 semantic lock으로 씁니다. 이 장면도 주문을 PENDING으로 만들고, 이 시뮬레이션에서 읽는 쪽은 PENDING을 봅니다.",
        ],
        note: {
          kind: "cost",
          text: "격리는 대응책으로 일부만 되살립니다. Richardson의 예제는 PENDING 주문의 취소 요청에 나중에 다시 하라는 오류를 돌려줍니다. 그런데 발송처럼 되돌릴 수 없는 단계도 있습니다. 그런 단계 뒤에서 실패하면 어떻게 할까요?",
        },
      },
      {
        keyword: "피벗",
        title: "피벗 뒤에서는 재시도로 끝까지 가기",
        scene: SCENES.pivot,
        body: [
          "Azure 문서는 **피벗**을 되돌릴 수 없는 지점으로, 그 뒤 단계를 멱등하고 일시 장애를 넘어 끝까지 가는 재시도 가능 단계로 설명합니다. 이 예제에서 shipOrder가 피벗이고, 그 뒤의 approveOrder는 보상 없이 재시도합니다.",
          "Step Functions에서는 __Retry__가 오류를 먼저 재시도하고, 해결되지 않은 오류만 __Catch__의 Next 상태(보상 체인의 입구)로 넘깁니다. States.ALL은 States.Runtime 오류를 잡지 못해, 그때는 보상 없이 실행이 실패합니다.",
          "이 장면에서 approveOrder는 일시 오류를 두 번 낸 뒤 성공하고, MaxAttempts는 3입니다.",
        ],
        note: {
          kind: "cost",
          text: "재시도를 다 쓰면 사람이 마무리해야 합니다. 이 시뮬레이션에서 MaxAttempts가 1이면 stuck으로 끝납니다. Azure 문서는 보상 자체도 실패할 수 있어 불일치가 남을 수 있다고 짚습니다. 오케스트레이터는 타임아웃이나 재시작 뒤 같은 명령을 다시 보내기도 합니다. 같은 명령이 두 번 오면 어떻게 될까요?",
        },
      },
      {
        keyword: "멱등성",
        title: "다시 온 보상 거르기",
        scene: SCENES.replyLost,
        body: [
          "Azure 문서는 일시 장애를 처리하고 **멱등성**을 보장해야 한다고 합니다. 이 예제의 오케스트레이터는 타임아웃이나 재시작 뒤 같은 명령을 다시 보내므로 참여자는 사가 id로 중복을 거릅니다.",
          "이 장면에서 refundPayment는 커밋되지만 응답이 사라지고, 오케스트레이터가 같은 보상을 다시 보냅니다. 이 시뮬레이션에서 결제 서비스는 사가 id를 알아보고 건너뜁니다. 중복을 거르지 않으면 환불이 두 번 되어 100이 됩니다.",
          "Temporal 문서는 모든 보상이 멱등해야 하고 앞 단계가 실행되지 않은 경우도 처리해야 한다고 합니다. 보상은 단계를 실행하기 전에 등록해서, 단계가 일부만 끝나고 실패해도 보상이 돌게 합니다.",
        ],
        note: {
          kind: "cost",
          text: "참여자마다 [멱등 컨슈머](idempotent-consumer)처럼 사가 id와 단계로 만든 메시지 id를 처리 기록에 남깁니다. 지금까지는 오케스트레이터가 단계를 이었습니다. 오케스트레이터 없이 단계를 이으면 어떨까요?",
        },
      },
      {
        keyword: "코레오그래피",
        title: "오케스트레이터 없이 이벤트로 잇기",
        scene: SCENES.choreography,
        body: [
          "**코레오그래피**에서는 서비스마다 도메인 이벤트를 내고 다음 서비스가 받아 이어가므로 조정 서비스가 없습니다. **오케스트레이션**은 오케스트레이터가 상태를 저장하고 명령을 보내며 보상을 맡지만, 오케스트레이터가 장애 지점이 됩니다.",
          "이 시뮬레이션에서 오케스트레이션은 단계마다 응답을 기다려, 같은 실패가 코레오그래피보다 두 배 늦게 끝납니다.",
        ],
        note: {
          kind: "cost",
          text: "흐름이 서비스에 흩어집니다. Azure 문서는 단계를 더할수록 흐름을 따라가기 어렵고, 참여자 사이에 순환 의존이 생길 위험이 있고 통합 테스트가 어렵다고 설명합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Saga",
        gloss:
          "Commits a business transaction that spans services as one local transaction per step, and undoes earlier steps with compensations on failure.",
      },
      {
        term: "Compensating transaction",
        gloss: "A transaction that offsets the business effect of a step that already committed.",
        slug: "compensating-transaction",
      },
      {
        term: "Semantic lock",
        gloss:
          "Marks a record of a running saga with a state such as PENDING, so other requests know it is in between.",
      },
      {
        term: "Pivot",
        gloss:
          "The step that is the point of no return. The steps after it are retried to the end, never compensated.",
      },
      {
        term: "Idempotence",
        gloss: "Receiving the same command several times has the same result as receiving it once.",
      },
      {
        term: "Choreography",
        gloss:
          "Each service publishes domain events and the next service picks them up, with no coordinator.",
      },
      {
        term: "Orchestration",
        gloss:
          "An orchestrator stores the saga's state, sends a command for each step and runs the compensations.",
      },
    ],
    chapters: [
      {
        keyword: "Saga",
        title: "Commit each step on its own",
        scene: SCENES.completed,
        body: [
          "One order passes through the order, inventory, payment and shipping services. With a database per service, one local ACID transaction can't cover the change. The microservices.io saga page rules [2PC](two-phase-commit) out in this situation and uses a **saga**.",
          "Each step commits to its own database and starts the next step with a message. It releases its locks as soon as it commits, so a long operation doesn't hold locks for long. In this scene the orchestrator sends createOrder, reserveStock, chargePayment, shipOrder and approveOrder in turn and waits for each reply.",
        ],
        note: {
          kind: "limit",
          text: "When a later step refuses, the earlier steps have already committed. So how do we undo a step that already committed?",
        },
      },
      {
        keyword: "Compensating transaction",
        title: "A compensation that writes back the old value",
        scene: SCENES.restore,
        body: [
          "Garcia-Molina and Salem's 1987 paper gives each step Ti a **compensating transaction** Ci, and guarantees that either T1...Tn runs, or T1...Tj followed by Cj...C1. In this scene, when shipOrder refuses, refundPayment, releaseStock and rejectOrder run in reverse order.",
          "In this scene releaseStock writes back the stock of 2 it read before reserving. In this simulation the unit another order took in the meantime disappears from the count.",
        ],
        note: {
          kind: "limit",
          text: "Writing back an old value also erases what other transactions changed in between. So what if, instead of writing back a value, we run the opposite business action?",
        },
      },
      {
        keyword: "Compensating transaction",
        title: "Undo with the opposite business action",
        scene: SCENES.semantic,
        body: [
          "A stock reservation is undone by releasing it, a charge by a refund. In the paper, compensating a seat reservation subtracts one from the number of reservations. It doesn't store and restore the seat count from when the reservation ran, because other transactions may have changed it in between. The paper says a compensation undoes Ti from a semantic point of view but does not necessarily return the database to the state that existed when Ti began.",
          "In this simulation releaseStock adds 1 back to the stock, and the other order's unit stays taken.",
        ],
        note: {
          kind: "limit",
          text: "A saga commits at every step, so other requests see the states in between. The paper notes that other transactions might see the effects of a partial saga execution, and that they are not notified when a compensation runs. In this simulation, a reader that looks after the charge sees a PLACED order that ends REJECTED. So what if the reader could tell that the order is still in progress?",
        },
      },
      {
        keyword: "Semantic lock",
        title: "Mark it PENDING",
        scene: SCENES.lock,
        body: [
          "The Azure docs list [lost updates](lost-update), [dirty reads](dirty-read) and fuzzy (nonrepeatable) reads as saga anomalies, and **semantic lock**, commutative updates, pessimistic view, reread values and version files as countermeasures. A pessimistic view moves updates into retryable transactions to eliminate dirty reads.",
          "Richardson's example creates the order as PENDING as a semantic lock. This scene creates it as PENDING too, and in this simulation the reader sees PENDING.",
        ],
        note: {
          kind: "cost",
          text: "Countermeasures bring back only part of the isolation. In Richardson's example, a cancel request on a PENDING order gets an error telling the client to try again later. But some steps, such as shipping, can't be undone. What happens when a step after one of them fails?",
        },
      },
      {
        keyword: "Pivot",
        title: "After the pivot, retry to the end",
        scene: SCENES.pivot,
        body: [
          "The Azure docs describe the **pivot** as the point of no return, and the steps after it as idempotent retryable transactions that reach the final state despite temporary failures. In this example shipOrder is the pivot, and approveOrder after it is retried, never compensated.",
          "In Step Functions, __Retry__ handles an error first, and only an error it doesn't resolve goes to the __Catch__'s Next state, which is where the compensation chain starts. States.ALL doesn't catch States.Runtime errors, so such an error fails the execution with no compensation.",
          "In this scene approveOrder succeeds after two transient errors, with MaxAttempts at 3.",
        ],
        note: {
          kind: "cost",
          text: "When the retries run out, a person has to finish the saga. In this simulation, with MaxAttempts at 1 the saga ends stuck. The Azure docs also note that compensating transactions might not always succeed, which can leave the system inconsistent. The orchestrator can also resend a command after a timeout or a restart. What happens when the same command arrives twice?",
        },
      },
      {
        keyword: "Idempotence",
        title: "The same compensation comes again",
        scene: SCENES.replyLost,
        body: [
          "The Azure docs say the system must handle transient failures and ensure **idempotence**. The orchestrator in this example resends a command after a timeout or a restart, so participants deduplicate by saga id.",
          "In this scene refundPayment commits but its reply is lost, and the orchestrator sends the same compensation again. In this simulation the payment service recognises the saga id and skips it. Without deduplication the refund runs twice and reaches 100.",
          "The Temporal docs say all compensations must be idempotent and handle the case where the forward step never ran. Registering a compensation before running its step makes it run even when the step fails after partial completion.",
        ],
        note: {
          kind: "cost",
          text: "Like an [idempotent consumer](idempotent-consumer), every participant records the message ids it handled, made from the saga id and the step. So far an orchestrator has chained the steps. What if the steps were chained without one?",
        },
      },
      {
        keyword: "Choreography",
        title: "Chain it with events, no orchestrator",
        scene: SCENES.choreography,
        body: [
          "In **choreography** each service publishes domain events and the next service picks them up, so no coordinator is needed. In **orchestration**, an orchestrator stores the state, sends commands and runs the compensations, but it becomes a point of failure.",
          "In this simulation orchestration waits for a reply at every step, so the same failure ends twice as late as with choreography.",
        ],
        note: {
          kind: "cost",
          text: "The flow is spread across services. The Azure docs say the workflow gets confusing as steps are added, there's a risk of cyclic dependency between participants, and integration testing is hard.",
        },
      },
    ],
  },
};
