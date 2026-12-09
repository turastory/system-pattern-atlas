import {
  DEFAULT_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/compensating-transaction/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/compensating-transaction.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  basic: DEFAULT_PARAMS,
  retry: { ...DEFAULT_PARAMS, hotelCancelErrors: 1, isHotelReplyLost: true },
  crash: { ...DEFAULT_PARAMS, crashAfter: 1 },
  unknown: { ...DEFAULT_PARAMS, car: "timeout-booked" },
  parallel: { ...DEFAULT_PARAMS, parallel: true },
  mail: { ...DEFAULT_PARAMS, mail: "early" },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "보상 트랜잭션",
        gloss:
          "이미 커밋한 단계의 효과를 반대 동작으로 상쇄하는 새 연산입니다. 원래 상태로 되돌리는 롤백과 다릅니다.",
      },
      {
        term: "재시도",
        gloss: "실패한 호출을 잠시 뒤 다시 보내는 일입니다. 보상은 성공할 때까지 재시도합니다.",
        slug: "retry",
      },
      {
        term: "멱등 키",
        gloss:
          "같은 요청의 모든 시도에 붙이는 키입니다. 받는 쪽은 이미 처리한 키를 알아보고 다시 반영하지 않습니다.",
        slug: "idempotency-key",
      },
      {
        term: "진행 기록",
        gloss:
          "워크플로가 단계와 보상마다 남기는 추가 전용 기록입니다. 다시 시작하면 이 기록에서 이어 갑니다.",
      },
      {
        term: "no-op 보상",
        gloss: "되돌릴 단계가 실행되지 않았으면 아무것도 바꾸지 않고 성공으로 끝나는 보상입니다.",
      },
      {
        term: "보상 순서",
        gloss:
          "보상을 실행하는 차례입니다. 흔히 최근 단계부터지만, 서로 무관한 보상은 함께 보낼 수 있습니다.",
      },
      {
        term: "되돌릴 수 없는 단계",
        gloss: "보낸 메일이나 법적 효력이 있는 행위처럼 효과를 취소할 수 없는 단계입니다.",
      },
    ],
    chapters: [
      {
        keyword: "보상 트랜잭션",
        title: "커밋한 예약을 반대 동작으로 상쇄하기",
        scene: SCENES.basic,
        body: [
          "여행 워크플로가 항공, 호텔, 렌터카를 차례로 예약합니다. 서비스마다 자기 DB에 커밋하므로, 렌터카가 거절할 때 항공과 호텔은 이미 커밋돼 있습니다. 데이터를 원래 상태로 되돌리면 그사이 다른 인스턴스가 바꾼 값까지 덮어쓸 수 있습니다.",
          "**보상 트랜잭션**은 반대 효과를 내는 새 연산입니다. 예약은 지우지 않고 취소로 바꾸고 환불합니다. Azure 문서는 항공권 취소가 전액 환불로 이어지지 않을 수 있다고 적고, 이 예제 SQL은 10% 수수료를 뺀 금액을 환불합니다. 워크플로는 단계마다 되돌리는 방법을 기록해 두고, 실패하면 끝낸 단계를 거슬러 가며 하나씩 되돌립니다.",
          "이 장면에서는 호텔을 먼저, 항공을 나중에 취소합니다. 단계 여럿을 엮고 보상하는 전체 흐름은 [사가](saga)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "취소 요청도 실패할 수 있습니다. Azure 문서는 보상 트랜잭션도 실패할 수 있는 [최종 일관성](eventual-consistency) 연산이라고 적습니다. 실패한 보상은 포기해도 될까요?",
        },
      },
      {
        keyword: "재시도",
        title: "성공할 때까지 보상 재시도하기",
        scene: SCENES.retry,
        body: [
          "보상을 포기하면 호텔 예약이 남습니다. Temporal 문서는 보상에 넉넉한 재시도 정책을 주고 워크플로 수준 타임아웃은 두지 말아, 보상이 성공할 때까지 **재시도**하게 하라고 합니다.",
          "재시도하면 같은 보상이 여러 번 도착할 수 있어 보상은 멱등해야 합니다. 모든 시도에 같은 **멱등 키**를 붙이면 호텔은 이미 처리한 키를 알아봅니다. PostgreSQL 17에서 이 예제의 cancel_room을 두 번 실행하자 환불은 90 한 번만 기록됐습니다.",
          "이 장면에서 호텔 취소의 첫 시도는 오류로 끝나고, 두 번째 시도는 반영됐지만 응답이 사라집니다. 세 번째 시도는 같은 키라 아무것도 바꾸지 않습니다. 이 시뮬레이션에서 키를 거르지 않으면 환불이 90+90이 됩니다.",
        ],
        note: {
          kind: "cost",
          text: "서비스마다 처리한 키나 상태를 남겨야 합니다. Temporal 방식대로 타임아웃 없이 재시도하면, 상대 서비스가 실패하는 동안 보상도 끝나지 않습니다. 그런데 재시도하는 워크플로 자체가 죽으면 어떻게 될까요?",
        },
      },
      {
        keyword: "진행 기록",
        title: "진행 기록에서 이어서 보상하기",
        scene: SCENES.crash,
        body: [
          "Azure 문서는 보상의 진행을 기록해 실패한 지점부터 다시 시작할 수 있어야 한다고 합니다. 단계를 처리하는 기반은 보상에 필요한 정보를 잃으면 안 됩니다. Azure의 참조 구현은 단계가 성공할 때마다 실행 상태와 그 보상을 Azure Cosmos DB에 기록합니다.",
          "이 장면에서 워크플로는 호텔을 취소한 뒤 멈추고, 0.9초 뒤 다시 시작해 **진행 기록**을 읽습니다. 호텔은 보상됐고 항공은 아직이므로 항공만 취소합니다. 이 시뮬레이션에서 기록이 메모리에만 있으면 다시 시작한 워크플로가 아무것도 모르고, 항공 예약이 남습니다.",
        ],
        note: {
          kind: "limit",
          text: "기록이 응답을 받은 단계만 담는다면 문제가 남습니다. 응답 없이 시간이 지난 단계는 실행됐는지 알 수 없습니다. 이런 단계는 어떻게 보상할까요?",
        },
      },
      {
        keyword: "no-op 보상",
        title: "실행됐는지 모르는 단계도 보상하기",
        scene: SCENES.unknown,
        body: [
          "Azure 문서는 단계가 바로 실패하지 않고 멈춰 있을 수 있어 타임아웃이 필요하다고 적습니다. Temporal은 보상을 단계 실행 전에 등록하라고 권합니다. 카드 결제가 됐는데 성공을 알리기 전에 단계가 실패해도 보상이 돌게 하려는 것입니다.",
          "그래서 보상은 단계가 실행되지 않은 경우도 처리해야 합니다. **no-op 보상**은 되돌릴 것이 없으면 아무것도 바꾸지 않고 성공합니다. PostgreSQL 17에서 예약 전에 cancel_room을 실행하자 취소만 기록됐고, 뒤늦게 온 예약 요청은 아무것도 예약하지 않았습니다. Camunda 8은 반대로 완료된 액티비티의 보상 핸들러만 부르고, 진행 중이거나 종료된 액티비티의 핸들러는 부르지 않습니다.",
          "이 장면에서 렌터카는 예약됐지만 응답이 사라집니다. 기록에는 시작만 남아 있고, 워크플로는 렌터카도 취소합니다. 이 시뮬레이션에서 응답을 받은 단계만 보상하면 렌터카 예약이 남습니다.",
        ],
        note: {
          kind: "cost",
          text: "모든 보상이 단계가 실행되지 않은 경우와 뒤늦게 실행되는 경우를 처리해야 합니다. 지금까지는 최근 단계부터 하나씩 보상했습니다. 이 순서가 꼭 필요할까요?",
        },
      },
      {
        keyword: "보상 순서",
        title: "서로 무관한 보상은 함께 보내기",
        scene: SCENES.parallel,
        body: [
          "Azure 문서는 보상이 원래 연산의 정확한 역순일 필요는 없고, 일부는 함께 실행할 수 있다고 적습니다. 불일치에 더 민감한 저장소가 있으면 그쪽부터 되돌리라고 합니다.",
          "Temporal은 모든 SDK에서 등록의 역순으로 보상을 실행합니다. Camunda 8은 보상 핸들러를 순서 없이 한꺼번에 부르고, 순서가 중요하면 액티비티마다 따로 보상을 일으키라고 합니다.",
          "이 장면에서 호텔과 항공 취소를 함께 보냅니다. 이 시뮬레이션에서 하나씩 보낼 때보다 0.7초 일찍 끝납니다.",
        ],
        note: {
          kind: "limit",
          text: "모든 효과를 취소로 상쇄할 수 있지는 않습니다. 이미 보낸 메일은 되돌릴 수 없습니다. 이런 단계는 어떻게 다룰까요?",
        },
      },
      {
        keyword: "되돌릴 수 없는 단계",
        title: "되돌릴 수 없는 효과는 뒤로 미루기",
        scene: SCENES.mail,
        body: [
          "Azure 문서는 외부 부수 효과나 법적 효력이 있는 행위처럼 안전하게 되돌릴 수 없는 연산이 있다고 적습니다. 보상할 수 있는 단계와 **되돌릴 수 없는 단계**를 가려, 되돌릴 수 없는 단계는 중요한 검증이 모두 성공한 뒤에 두라고 합니다.",
          "Garcia-Molina와 Salem의 사가 논문은 보낸 편지처럼 되돌리기 어려운 행동을, 문제를 설명하는 두 번째 편지로 보상할 수 있다고 썼습니다. 이 장면은 예약 확인 메일을 항공 예약 직후에 보냅니다. 렌터카가 거절하자 보상으로 취소 안내 메일을 보내, 고객은 메일 두 통을 받습니다. 이 시뮬레이션에서 메일을 렌터카 예약 뒤로 옮기면 메일은 한 통도 나가지 않습니다.",
          "Helland와 Campbell은 지킬 수 없게 된 약속에 사과하는 일이 모든 업무에 있다고 썼습니다. 정해 둔 경우는 __사과(apology)__ 코드가 처리하고, 나머지는 사람에게 넘깁니다. Azure 문서도 사람의 개입만이 답일 때 원인을 담은 알림을 올리라고 합니다. Stripe는 환불이 실패하면 refund.failed 이벤트를 보내고, 다른 방법으로 환불하라고 안내합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Compensating transaction",
        gloss:
          "A new operation that offsets the effect of a step that already committed with the opposite action. Not a rollback to the original state.",
      },
      {
        term: "Retry",
        gloss:
          "Sending a failed call again after a short wait. A compensation is retried until it succeeds.",
        slug: "retry",
      },
      {
        term: "Idempotency key",
        gloss:
          "A key every attempt of one request carries. The receiver recognises a key it already handled and doesn't apply it again.",
        slug: "idempotency-key",
      },
      {
        term: "Progress log",
        gloss:
          "An append-only record the workflow writes for every step and compensation. A restarted workflow continues from it.",
      },
      {
        term: "No-op compensation",
        gloss:
          "A compensation that changes nothing and succeeds when the step it undoes never ran.",
      },
      {
        term: "Compensation order",
        gloss:
          "The order compensations run in. Usually newest first, but unrelated ones can be sent together.",
      },
      {
        term: "Irreversible step",
        gloss:
          "A step whose effect can't be cancelled, such as a sent email or a legally binding action.",
      },
    ],
    chapters: [
      {
        keyword: "Compensating transaction",
        title: "Offset committed bookings with the opposite action",
        scene: SCENES.basic,
        body: [
          "A trip workflow books a flight, a hotel and a car in turn. Each service commits to its own database, so when the car rental refuses, the flight and the hotel have already committed. Restoring the data to its original state can overwrite changes other instances made in between.",
          "A **compensating transaction** is a new operation with the opposite effect. The booking isn't deleted: it is cancelled and refunded. The Azure docs note that canceling a flight reservation might not entitle the customer to a complete refund, and this example's SQL refunds the price minus a 10% fee. The workflow records how to undo each step and, on failure, rewinds through the completed steps and reverses each one.",
          "In this scene the hotel is cancelled first and the flight after it. The whole flow that chains steps and their compensations is the [saga](saga).",
        ],
        note: {
          kind: "limit",
          text: "A cancellation can fail too. The Azure docs say compensating transactions are [eventually consistent](eventual-consistency) operations and can fail. Can a failed compensation be given up?",
        },
      },
      {
        keyword: "Retry",
        title: "Retry a compensation until it succeeds",
        scene: SCENES.retry,
        body: [
          "Giving up leaves the hotel booked. The Temporal docs say to give compensations generous retry policies and no Workflow-level timeouts, so they **retry** until they succeed.",
          "With retries the same compensation can arrive more than once, so it must be idempotent. When every attempt carries the same **idempotency key**, the hotel recognises a key it already handled. On PostgreSQL 17, running this example's cancel_room twice recorded one refund of 90.",
          "In this scene the hotel cancellation's first attempt ends in an error, and the second is applied but its reply is lost. The third carries the same key and changes nothing. In this simulation, without the key check the refund becomes 90+90.",
        ],
        note: {
          kind: "cost",
          text: "Every service keeps the keys or states it handled. Retried without a timeout as Temporal advises, a compensation doesn't finish while the other service keeps failing. But what if the workflow doing the retrying dies?",
        },
      },
      {
        keyword: "Progress log",
        title: "Resume compensating from the progress log",
        scene: SCENES.crash,
        body: [
          "The Azure docs say the system should record progress so that it can resume the compensating transaction from the point of failure. The infrastructure that handles the steps mustn't lose the information required to compensate. Azure's reference implementation records the execution state and the compensating action in Azure Cosmos DB as each step succeeds.",
          "In this scene the workflow stops after cancelling the hotel, restarts 0.9 s later and reads the **progress log**. The hotel is compensated and the flight isn't, so it cancels only the flight. In this simulation, with the log only in memory the restarted workflow knows nothing and the flight stays booked.",
        ],
        note: {
          kind: "limit",
          text: "If the log holds only the steps that answered, a gap remains. A step that timed out without a reply may or may not have run. How do we compensate such a step?",
        },
      },
      {
        keyword: "No-op compensation",
        title: "Compensate a step that may not have run",
        scene: SCENES.unknown,
        body: [
          "The Azure docs say a step might not fail immediately but get blocked, so a timeout is needed. Temporal recommends registering a compensation before running its step, so it runs even when a credit card is charged but the step fails before returning success.",
          "So a compensation must handle the case where its step never ran. A **no-op compensation** changes nothing and succeeds when there is nothing to undo. On PostgreSQL 17, cancel_room before any booking recorded only the cancellation, and a booking request that arrived late booked nothing. Camunda 8 does the opposite: it invokes the compensation handlers of completed activities only, never those of active or terminated ones.",
          "In this scene the car is booked but the reply is lost. The log holds only its start, and the workflow cancels the car too. In this simulation, compensating only the steps that answered leaves the car booked.",
        ],
        note: {
          kind: "cost",
          text: "Every compensation must handle a step that never ran or runs late. So far compensations have run one at a time, newest first. Is that order needed?",
        },
      },
      {
        keyword: "Compensation order",
        title: "Send unrelated compensations together",
        scene: SCENES.parallel,
        body: [
          "The Azure docs say a compensating transaction might not need to undo the work in the exact reverse order, and some undo steps can run in parallel. If one data store is more sensitive to inconsistencies, undo its changes first.",
          "Temporal runs compensations in reverse order of registration in every SDK. Camunda 8 invokes the compensation handlers all at once without any specific order, and says to trigger compensation per activity when the order matters.",
          "In this scene the hotel and flight cancellations go out together. In this simulation that finishes 0.7 s sooner than one at a time.",
        ],
        note: {
          kind: "limit",
          text: "Not every effect can be cancelled. A sent email can't be taken back. How do we handle such a step?",
        },
      },
      {
        keyword: "Irreversible step",
        title: "Put irreversible effects last",
        scene: SCENES.mail,
        body: [
          "The Azure docs say some operations, such as external side effects or legally binding actions, can't be safely or meaningfully undone. Identify compensable versus **irreversible steps**, and design the workflow so irreversible steps occur only after all critical validations succeed.",
          "The Garcia-Molina and Salem sagas paper says an action that is hard to undo, like sending a letter, can be compensated by a second letter explaining the problem. This scene mails a confirmation right after booking the flight. When the car rental refuses, the compensation mails a cancellation notice, and the customer gets two emails. In this simulation, moving the mail after the car booking sends no email at all.",
          "Helland and Campbell wrote that every business includes apologies for promises it can't keep. Specially designed __apology__ code handles the expected cases and the rest goes to a person. The Azure docs also say that when manual intervention is the only way, the system should raise an alert with the reason. Stripe sends a refund.failed event when a refund fails and says to arrange another way to refund the customer.",
        ],
      },
    ],
  },
};
