import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/compensating-transaction.tsv
// hotel-compensation.sql은 research/verify/compensating-transaction/run.sh가 postgres:17.12에서 실행해 기록합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "나중 단계가 실패하면 앞 단계를 되돌려야 할 때. Azure 문서는 업무 하나가 여러 단계, 서비스, 데이터 저장소에 걸치고 원자적 트랜잭션에 기댈 수 없는 경우를 듭니다. 앞 단계는 이미 커밋했으므로 롤백 대신 반대 효과를 내는 연산으로 상쇄합니다.",
    "되돌리는 데 업무 규칙이 필요할 때. 예약 취소나 부분 환불처럼 데이터를 되쓰는 것으로 끝나지 않는 경우입니다. Stripe는 완료 전 결제 취소에는 비용이 없지만, 성공한 결제의 환불에는 수수료가 붙을 수 있고 원래 결제의 처리 수수료는 돌려주지 않는다고 적습니다.",
    "이미 끝난 작업을 고객이 취소할 때. Azure 문서는 나중 단계의 실패와 함께, 완료된 작업을 클라이언트가 명시적으로 취소하는 경우를 보상의 두 번째 계기로 듭니다. 이때도 저장해 둔 보상 기록을 읽어 서비스마다 보상 명령을 보냅니다.",
  ],
  whenNotToUse: [
    "재시도로 끝낼 수 있는 일시 장애일 때. Azure 문서는 안전하게 재시도할 수 있고 실패가 대부분 일시적이면 재시도만으로 충분하고, 보상은 불필요한 복잡성을 더한다고 적습니다. 참조 구현도 재시도를 먼저 하고, 재시도를 다 쓰거나 일시 장애가 아닐 때만 보상합니다.",
    "중간 상태가 잠시라도 어긋나면 안 될 때. 보상은 이미 커밋한 뒤에 돌므로 그 사이의 불일치가 보입니다. Azure 문서는 일시적인 불일치를 견딜 수 없거나 보상으로 올바른 상태를 되살릴 수 없으면 강한 일관성이나 원자적 트랜잭션을 쓰라고 합니다.",
    "단계의 효과를 되돌릴 수 없을 때. 외부로 나간 부수 효과나 법적 효력이 있는 행위는 안전하게 되돌릴 수 없습니다. Azure 문서는 이런 단계를 중요한 검증이 모두 끝난 뒤에 두라고 합니다. 이 시뮬레이션에서 확인 메일을 먼저 보내면 보상은 취소 안내 메일을 한 통 더 보내는 것뿐입니다.",
    "다른 길로 가는 편이 취소보다 나을 때. Azure 문서의 여행 예에서 호텔 예약이 실패하면 항공권을 모두 취소하기보다 다른 호텔을 권하는 편이 낫고, 취소는 고객이 정합니다. 영향이 크거나 자동화하기 어려운 결정에는 사람을 넣으라고 합니다.",
  ],
  cases: [
    {
      title: "Temporal: 단계 전에 등록하는 보상",
      scenario:
        "보상을 단계 실행 전에 등록하고, 실패하면 등록의 역순으로 실행합니다. 카드 결제는 됐는데 성공을 알리기 전에 단계가 실패해도 보상이 돌게 하려는 것입니다. 그래서 모든 보상은 멱등해야 하고 단계가 실행되지 않은 경우에는 아무것도 하지 않아야 합니다. 문서는 보상에 넉넉한 재시도 정책을 주고 워크플로 수준 타임아웃은 두지 말라고 합니다.",
      sourceLabel: "Temporal docs: Saga Pattern",
      sourceUrl: "https://docs.temporal.io/design-patterns/saga-pattern",
    },
    {
      title: "Camunda 8: BPMN 보상 이벤트",
      scenario:
        "완료된 액티비티의 보상 핸들러만 부릅니다. 진행 중이거나 종료된 액티비티의 핸들러는 부르지 않습니다. 보상 던지기 이벤트는 핸들러를 순서 없이 한꺼번에 부르므로, 순서가 중요하면 액티비티마다 따로 보상을 일으킵니다.",
      sourceLabel: "Camunda 8 Docs: Compensation events",
      sourceUrl: "https://docs.camunda.io/docs/components/modeler/bpmn/compensation-events/",
    },
    {
      title: "Stripe: 결제 취소와 환불",
      scenario:
        "완료 전 결제는 비용 없이 취소하고, 성공한 결제는 환불로 상쇄합니다. 환불에는 수수료가 붙을 수 있고 원래 결제의 처리 수수료는 돌아오지 않습니다. 고객의 계좌가 닫혀 있으면 환불도 실패할 수 있고, 그때 Stripe는 refund.failed 이벤트를 보내며 다른 방법으로 환불하라고 안내합니다.",
      sourceLabel: "Stripe Docs: Refund and cancel payments",
      sourceUrl: "https://docs.stripe.com/refunds",
    },
    {
      title: "Azure 참조 구현: 오케스트레이터와 보상 기록",
      scenario:
        "단계가 성공할 때마다 그 보상을 기록해 둡니다. Azure Container Apps의 오케스트레이터가 Azure Service Bus로 단계를 보내고, 실행 상태와 보상을 Azure Cosmos DB에 남깁니다. 보상이 일시적으로 실패하면 Service Bus의 재시도로 마무리합니다. 재시도해도 실패하면 메시지를 데드 레터 큐로 옮기고, 실패 이유와 상관 ID를 담은 알림을 올립니다.",
      sourceLabel: "Azure Architecture Center: Compensating Transaction pattern",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/patterns/compensating-transaction",
    },
  ],
  alternatives: [
    {
      name: "사가",
      slug: "saga",
      reason:
        "보상할 단계가 여럿이고 그 흐름을 조율해야 할 때. 사가는 단계마다 보상 트랜잭션을 두고, 실패한 단계 앞의 커밋된 단계를 최근 것부터 보상합니다. 되돌릴 수 없는 피벗 단계와 그 뒤의 재시도도 다룹니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "실패가 일시적이라 앞으로 갈 수 있을 때. 보상보다 먼저 씁니다. 보상 자체도 포기할 수 없어 성공할 때까지 재시도하므로, 보상은 멱등해야 합니다.",
    },
    {
      name: "멱등 키",
      slug: "idempotency-key",
      reason:
        "보상과 함께 씁니다. 같은 보상의 모든 시도에 같은 키를 붙이면, 응답이 사라져 다시 보낸 취소도 한 번만 환불됩니다.",
    },
    {
      name: "2단계 커밋",
      slug: "two-phase-commit",
      reason:
        "중간 상태가 보이면 안 되고 모든 참여자가 준비 단계를 지원할 때. 커밋 전에 모두의 동의를 받아 보상할 일 자체를 없앱니다. 코디네이터 장애 동안 잠금이 남습니다.",
    },
  ],
};
