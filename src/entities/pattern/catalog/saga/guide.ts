import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/saga.tsv
// order-saga.asl.json은 research/verify/saga/run.sh가 asl-validator 4.0.0으로 검증합니다.
export const guide: PatternGuide = {
  origin:
    "Hector Garcia-Molina와 Kenneth Salem이 1987년 논문 「Sagas」에서 이름 붙였습니다. 오래 걸리는 트랜잭션(LLT)이 잠금을 오래 쥐어 다른 트랜잭션을 늦추는 문제에서 출발했습니다. LLT를 다른 트랜잭션과 섞여 실행될 수 있는 트랜잭션 T1...Tn으로 나누고, 각 Ti에 보상 트랜잭션 Ci를 둡니다. 시스템은 T1...Tn 전체가 실행되거나, T1...Tj 뒤에 Cj...C1이 실행되도록 보장합니다. 논문의 예는 항공 좌석 예약입니다.",
  whenToUse: [
    "한 업무가 DB가 다른 여러 서비스를 거칩니다. 서비스마다 DB를 따로 두면 로컬 ACID 트랜잭션 하나로 묶을 수 없습니다. microservices.io는 이 상황에서 2PC를 선택지에서 빼고 사가를 씁니다. 각 단계는 자기 DB에 커밋하고 다음 단계를 메시지나 이벤트로 시작합니다.",
    "단계마다 업무상 되돌리는 방법이 있습니다. 재고 예약은 해제로, 결제는 환불로 상쇄합니다. 논문은 보상이 의미상 되돌릴 뿐, Ti가 시작될 때의 DB 상태로 돌려놓는다는 보장은 없다고 적습니다.",
    "긴 작업이 잠금을 오래 쥐면 안 됩니다. 논문은 LLT가 커밋할 때까지 잠금을 쥐어 다른 트랜잭션이 오래 기다리는 문제를 다룹니다. 사가의 각 단계는 커밋하는 즉시 잠금을 풉니다.",
  ],
  whenNotToUse: [
    "중간 상태가 보이면 안 됩니다. 사가는 단계마다 커밋하므로 다른 요청이 중간 상태를 봅니다. 논문도 다른 트랜잭션이 부분 실행의 효과를 볼 수 있고, 보상할 때 그 트랜잭션에 알리지 않는다고 적습니다. 이 시뮬레이션에서 결제 뒤에 읽은 쪽은 PLACED 주문을 보지만 주문은 REJECTED로 끝납니다.",
    "되돌릴 수도, 재시도로 끝낼 수도 없는 단계가 둘 이상입니다. Azure 문서에서 피벗은 되돌릴 수 없는 지점이고, 피벗 뒤 단계는 재시도로 최종 상태에 이르러야 합니다. 피벗 앞은 모두 보상할 수 있어야 하므로 이런 단계는 피벗 하나만 둘 수 있습니다. 발송과 외부 결제 확정이 모두 되돌릴 수 없다면 둘 중 하나는 재시도로 끝낼 수 있게 바꿔야 합니다.",
    "위험이 큰 갱신은 분산 트랜잭션이 맞을 수 있습니다. Azure 문서는 위험에 따라 방식을 고르라고 하고, 위험이 낮은 갱신에는 사가, 높은 갱신에는 분산 트랜잭션을 예로 듭니다. 모든 참여자가 XA나 PREPARE TRANSACTION을 지원해야 하고 코디네이터 장애 동안 잠금이 남습니다.",
  ],
  tradeoffs: [
    "보상은 이전 값을 되쓰지 않습니다. 논문의 좌석 예약 보상은 예약 수를 하나 뺍니다. 예약 당시의 좌석 수를 저장했다가 되쓰지 않는 이유는 그 사이 다른 트랜잭션이 좌석 수를 바꿨을 수 있어서입니다. 이 시뮬레이션의 restore-snapshot은 예약 전 재고 2를 되써서, 그 사이 다른 주문이 잡은 1개가 재고에서 사라집니다.",
    "격리는 대응책으로 일부만 되살립니다. Azure 문서는 갱신 손실, 더티 리드, 반복 불가능 읽기를 사가의 이상 현상으로 들고, 대응책으로 semantic lock, commutative updates, pessimistic view, reread values, version files를 듭니다. Richardson의 예제는 주문을 PENDING으로 만들어 semantic lock으로 쓰고, PENDING 주문의 취소 요청에는 나중에 다시 하라는 오류를 돌려줍니다. pessimistic view는 갱신을 재시도 가능 단계로 옮겨 더티 리드를 없앱니다. 이 시뮬레이션의 semantic-lock에서 읽는 쪽은 PENDING을 봅니다.",
    "피벗 뒤에서는 앞으로만 갑니다. Azure 문서는 피벗을 되돌릴 수 없는 지점으로, 그 뒤 단계를 멱등하고 일시 장애를 넘어 끝까지 가는 재시도 가능 단계로 설명합니다. 보상 자체가 실패할 수 있어 불일치가 남을 수 있다는 점도 짚습니다. Step Functions에서는 Retry가 오류를 먼저 재시도하고, 해결되지 않은 오류만 Catch의 Next 상태(보상 체인의 입구)로 넘깁니다. States.ALL은 States.Runtime 오류를 잡지 못해, 그때는 보상 없이 실행이 실패합니다. 이 시뮬레이션에서 approveOrder는 두 번 일시 오류 뒤 성공하고, MaxAttempts가 1이면 stuck으로 끝나 사람이 마무리해야 합니다.",
    "코레오그래피는 흐름이 서비스에 흩어집니다. 서비스마다 도메인 이벤트를 내고 다음 서비스가 받아 이어가므로 조정 서비스가 없습니다. Azure 문서는 단계를 더할수록 흐름을 따라가기 어렵고, 참여자 사이에 순환 의존이 생길 위험이 있고 통합 테스트가 어렵다고 설명합니다. 오케스트레이션은 오케스트레이터가 상태를 저장하고 명령을 보내며 보상을 맡지만, 오케스트레이터가 장애 지점이 됩니다. AWS Step Functions, Temporal, Camunda 같은 워크플로 엔진이 오케스트레이터를 맡습니다. Camunda는 보상 throw 이벤트에 이르면 완료된 모든 활동의 보상 핸들러를 실행합니다. 이 시뮬레이션에서 오케스트레이션은 단계마다 응답을 기다려 같은 실패가 코레오그래피보다 두 배 늦게 끝납니다.",
    "단계와 보상은 다시 실행될 수 있습니다. Azure 문서는 일시 장애를 처리하고 멱등성을 보장해야 한다고 합니다. 이 예제의 오케스트레이터는 타임아웃이나 재시작 뒤 같은 명령을 다시 보내므로 참여자는 사가 id로 중복을 거릅니다. Temporal 문서는 모든 보상이 멱등해야 하고 앞 단계가 실행되지 않은 경우도 처리해야 한다고 합니다. 보상은 단계를 실행하기 전에 등록해서, 단계가 일부만 끝나고 실패해도 보상이 돌게 합니다.",
  ],
  cases: [
    {
      title: "AWS Step Functions 예제: 여행 예약 사가",
      scenario:
        "결제가 실패하면 환불, 렌터카 취소, 항공 취소 순으로 되돌립니다. 상태 머신은 항공 예약, 렌터카 예약, 결제, 항공 확정, 렌터카 확정, 성공 알림 순으로 진행합니다. 어느 단계든 실패하면 거꾸로 실패해 가며 마지막에 실패 메시지로 끝납니다. 테스트용 run_type 값으로 단계마다 실패를 흉내 낼 수 있습니다.",
      sourceLabel: "GitHub: aws-samples/step-functions-workflows-collection, saga-pattern-cdk",
      sourceUrl:
        "https://github.com/aws-samples/step-functions-workflows-collection/tree/main/saga-pattern-cdk",
    },
    {
      title: "FTGO CreateOrderSaga (Eventuate Tram)",
      scenario:
        "결제 승인을 피벗으로 두고 그 뒤 단계에는 보상을 두지 않습니다. 『Microservices Patterns』의 예제 앱에서 주문 서비스는 주문을 저장한 뒤 주문 생성 사가를 시작합니다. 사가의 첫 단계에는 그 주문의 보상(주문 거절)만 있고, 이어서 소비자 검증, 주방 티켓 생성(보상: 티켓 취소), 결제 승인, 티켓 확정, 주문 승인 순으로 진행합니다. 오케스트레이터가 참여자에게 명령을 보내고 응답을 받아 다음 단계를 정합니다.",
      sourceLabel: "GitHub: microservices-patterns/ftgo-application, CreateOrderSaga.java",
      sourceUrl:
        "https://github.com/microservices-patterns/ftgo-application/blob/master/ftgo-order-service/src/main/java/net/chrisrichardson/ftgo/orderservice/sagas/createorder/CreateOrderSaga.java",
    },
    {
      title: "Temporal: 워크플로 코드로 쓰는 사가",
      scenario:
        "보상을 단계 실행 전에 등록하고 실패하면 역순으로 실행합니다. 모든 SDK에서 보상은 등록의 역순(LIFO)으로 돕니다. Temporal의 durable execution은 Worker가 죽은 뒤에도 보상이 실행되도록 보장하고, 문서는 보상에 넉넉한 재시도 정책을 주고 워크플로 수준 타임아웃은 두지 말라고 합니다.",
      sourceLabel: "Temporal docs: Saga Pattern",
      sourceUrl: "https://docs.temporal.io/design-patterns/saga-pattern",
    },
  ],
  alternatives: [
    {
      name: "2단계 커밋",
      slug: "two-phase-commit",
      reason:
        "중간 상태가 보이면 안 되고 모든 참여자가 2PC를 지원할 때 씁니다. 참여자는 XA나 PREPARE TRANSACTION으로 준비 단계를 지원해야 합니다. 커밋까지 잠금을 쥐어 격리를 지키지만, 준비를 마친 뒤 코디네이터가 결정을 알리기 전에 죽으면 참여자는 잠금을 쥔 채 기다립니다.",
    },
    {
      name: "트랜잭셔널 아웃박스",
      slug: "transactional-outbox",
      reason:
        "사가와 함께 씁니다. 각 단계의 로컬 커밋과 다음 단계로 보낼 메시지를 한 트랜잭션에 저장해, 커밋됐는데 메시지가 빠지는 일을 막습니다.",
    },
    {
      name: "멱등 컨슈머",
      slug: "idempotent-consumer",
      reason:
        "사가와 함께 씁니다. 참여자가 사가 id와 단계로 만든 메시지 id를 처리 기록에 남겨, 다시 온 명령이나 보상을 한 번만 반영합니다.",
    },
    {
      name: "보상 트랜잭션",
      reason:
        "여러 단계를 조율하지 않고 한 작업만 되돌릴 때 씁니다. 사가는 단계마다 이것을 하나씩 두고 실패 지점에서 역순으로 실행합니다.",
    },
  ],
};
