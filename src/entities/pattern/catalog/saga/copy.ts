import type {
  CompensationStyle,
  Coordination,
  Service,
} from "@/entities/pattern/catalog/saga/simulation";
import type { Ending, StepKind } from "@/entities/pattern/catalog/saga/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the saga stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "사가 시뮬레이션",
    orchestrator: "오케스트레이터",
    client: "클라이언트",
    reader: "읽는 요청",
    otherOrder: "다른 주문",
    services: {
      order: "주문",
      inventory: "재고",
      payment: "결제",
      shipping: "배송",
    } satisfies Record<Service, string>,
    sagaStatus: "SagaStatus",
    /** Captions over each service's value. */
    values: {
      order: "주문 상태",
      inventory: "남은 재고",
      payment: "결제액",
      shipping: "발송",
    } satisfies Record<Service, string>,
    held: (count: number) => `예약 ${count}`,
    refunded: (amount: number) => `환불 ${amount}`,
    shipped: "발송",
    readerSaw: "읽은 주문",
    /** Suffix after a step name. */
    stepSuffix: {
      commit: "",
      refuse: "거절",
      error: "오류",
      compensate: "",
      repeat: "또 실행",
      skip: "건너뜀",
      other: "",
    } satisfies Record<StepKind, string>,
    otherStep: "다른 주문 -1",
    lost: "응답 유실",
    endings: {
      completed: "완료",
      compensated: "보상 완료",
      stuck: "stuck: 사람이 마무리",
      "double-refund": "이중 환불",
      "stock-mismatch": "재고 불일치",
    } satisfies Record<Ending, string>,
    sagaTitle: "사가",
    coordination: "조정 방식",
    coordinations: {
      orchestration: "오케스트레이션",
      choreography: "코레오그래피",
    } satisfies Record<Coordination, string>,
    coordinationTip:
      "오케스트레이션은 오케스트레이터가 명령을 보내고 응답을 받습니다. 코레오그래피는 서비스가 이벤트로 다음 서비스를 부릅니다.",
    retries: "재시도",
    retriesTip: "일시 오류와 보상 실패를 이 횟수만큼 다시 보냅니다. 다 쓰면 stuck으로 끝납니다.",
    failTitle: "실패 지점",
    failTip:
      "고른 단계가 실패합니다. approveOrder는 일시 오류 두 번 뒤 성공하고, 나머지는 업무상 거절입니다. 점 색은 지금 설정에서 끝나는 모습입니다.",
    failStep: "실패하는 단계",
    failNone: "없음",
    lostReply: "보상 응답 유실",
    lostReplyTip:
      "첫 보상은 커밋되지만 응답이 사라집니다. 오케스트레이터(코레오그래피는 브로커)가 같은 보상을 다시 보냅니다.",
    noCompensation: "보상 없음",
    compensationTitle: "보상과 격리",
    release: "재고 되돌리기",
    releaseStyles: {
      semantic: "+1 더하기",
      "restore-snapshot": "예약 전 값 되쓰기",
    } satisfies Record<CompensationStyle, string>,
    releaseTip:
      "+1은 예약한 만큼 되돌립니다. 예약 전 값을 되쓰면 그 사이 다른 주문이 잡은 재고가 사라집니다.",
    idempotent: "멱등 처리",
    idempotentSpec: "sagaId로 중복 확인",
    idempotentTip: "참여자가 처리한 사가 id를 기억해 같은 명령이 다시 오면 건너뜁니다.",
    semanticLock: "semantic lock",
    semanticLockSpec: "status PENDING",
    semanticLockTip:
      "주문을 PENDING으로 만들어 사가가 끝나기 전임을 알립니다. 읽는 쪽은 확정되지 않은 주문을 알아봅니다.",
    readAt: "읽는 시점",
    readAtTip: "다른 요청이 이 시각에 주문 상태를 읽습니다.",
  },
  en: {
    title: "Saga simulation",
    orchestrator: "Orchestrator",
    client: "Client",
    reader: "Reader",
    otherOrder: "Other order",
    services: {
      order: "Order",
      inventory: "Inventory",
      payment: "Payment",
      shipping: "Shipping",
    } satisfies Record<Service, string>,
    sagaStatus: "SagaStatus",
    values: {
      order: "Order status",
      inventory: "Stock left",
      payment: "Charged",
      shipping: "Shipped",
    } satisfies Record<Service, string>,
    held: (count: number) => `${count} held`,
    refunded: (amount: number) => `refunded ${amount}`,
    shipped: "yes",
    readerSaw: "Reader saw",
    stepSuffix: {
      commit: "",
      refuse: "refused",
      error: "error",
      compensate: "",
      repeat: "again",
      skip: "skipped",
      other: "",
    } satisfies Record<StepKind, string>,
    otherStep: "other order -1",
    lost: "reply lost",
    endings: {
      completed: "Completed",
      compensated: "Compensated",
      stuck: "stuck: needs a person",
      "double-refund": "Refunded twice",
      "stock-mismatch": "Stock mismatch",
    } satisfies Record<Ending, string>,
    sagaTitle: "Saga",
    coordination: "Coordination",
    coordinations: {
      orchestration: "Orchestration",
      choreography: "Choreography",
    } satisfies Record<Coordination, string>,
    coordinationTip:
      "In orchestration the orchestrator sends commands and waits for replies. In choreography each service calls the next with an event.",
    retries: "Retries",
    retriesTip:
      "Transient errors and failed compensations are sent again this many times. Then the saga ends stuck.",
    failTitle: "Failure point",
    failTip:
      "The chosen step fails. approveOrder fails twice transiently, then succeeds; the others are business refusals. Dot colours show how each ends with these settings.",
    failStep: "Failing step",
    failNone: "None",
    lostReply: "Compensation reply lost",
    lostReplyTip:
      "The first compensation commits, but its reply is lost. The orchestrator (in choreography, the broker) sends the same compensation again.",
    noCompensation: "no compensation",
    compensationTitle: "Compensation and isolation",
    release: "Stock release",
    releaseStyles: {
      semantic: "add 1 back",
      "restore-snapshot": "write old count",
    } satisfies Record<CompensationStyle, string>,
    releaseTip:
      "Adding 1 back undoes only this reservation. Writing back the old count erases stock another order took meanwhile.",
    idempotent: "Idempotent",
    idempotentSpec: "dedupe by sagaId",
    idempotentTip:
      "Participants remember the saga ids they handled and skip a command that comes again.",
    semanticLock: "semantic lock",
    semanticLockSpec: "status PENDING",
    semanticLockTip:
      "The order is created as PENDING to mark the saga unfinished. Readers can tell the order isn't final.",
    readAt: "Read at",
    readAtTip: "Another request reads the order status at this time.",
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
