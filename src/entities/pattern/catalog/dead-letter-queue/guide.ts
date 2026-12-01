import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/dead-letter-queue.tsv
// orders-queue.yaml은 research/verify/dead-letter-queue가 cfn-lint로 확인합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "실패하는 메시지 하나가 뒤 메시지를 막을 때 씁니다. SQS FIFO 큐는 순서를 지키려고 실패한 메시지를 지우거나 만료될 때까지 그 메시지 그룹을 막고, DLQ가 있으면 수신 횟수 기준을 채운 뒤 그리로 보냅니다. Uber는 Kafka 컨슈머가 실패한 메시지 때문에 새 오프셋을 커밋하지 못해 배치가 막힌다고 설명합니다. 이 시뮬레이션에서 DLQ가 없으면 m-4는 19단계에, maxReceiveCount가 3이면 12단계에 처리됩니다.",
    "재시도로 고쳐지지 않는 실패를 따로 모아 조사할 때 씁니다. 형식이 깨진 본문이나 코드가 모르는 값은 몇 번을 다시 받아도 실패합니다. AWS 문서는 DLQ에 격리한 메시지와 로그의 예외를 보고 처리가 실패한 이유를 찾으라고 합니다. 이런 메시지를 계속 재시도하는 문제는 독 메시지(poison-message) 항목에 있습니다.",
    "브로커가 수신 횟수를 세 주면 설정만으로 붙습니다. SQS는 redrive policy의 maxReceiveCount(1~1,000), Azure Service Bus는 MaxDeliveryCount(기본 10), RabbitMQ 쿼럼 큐는 delivery-limit(4.0부터 기본 20)을 넘긴 메시지를 옮깁니다. Kafka에서는 Spring Kafka 같은 컨슈머 라이브러리나 Kafka Connect가 DLQ 토픽에 직접 씁니다.",
  ],
  whenNotToUse: [
    "순서가 바뀌면 안 되는 메시지에는 쓰지 않습니다. AWS 문서는 메시지나 작업의 정확한 순서를 깨고 싶지 않으면 FIFO 큐에 DLQ를 쓰지 말라고 합니다. 앞의 편집이 뒤 편집의 맥락을 바꾸는 영상 편집 지시 목록을 예로 듭니다. 이 시뮬레이션에서 m-3를 재처리하면 m-1, m-2, m-4, m-5, m-6, m-3 순서로 처리됩니다.",
    "일시적 실패만 있으면 maxReceiveCount를 낮게 두지 않습니다. AWS 문서는 1로 두면 한 번만 실패해도 DLQ로 옮겨지니 재시도할 만큼 높게 잡으라고 합니다. 이 시뮬레이션에서 두 번 실패하고 세 번째에 성공할 메시지는 maxReceiveCount 2면 DLQ로 가고, 3이면 순서대로 처리됩니다.",
    "모든 메시지가 같은 원인으로 실패하는 장애에는 맞지 않습니다. redrive policy는 원인을 가리지 않고 maxReceiveCount를 넘긴 메시지를 모두 옮깁니다. 하류 서비스가 내려가면 정상 메시지가 줄줄이 DLQ로 가고, 복구 뒤 전부 재처리해야 합니다. 이 항목은 이런 장애에서 재시도 간격을 늘리거나 소비를 멈추기를 권합니다. Spring Kafka에는 백오프 동안 리스너 컨테이너를 멈춰 두는 ContainerPausingBackOffHandler와, 예외가 나면 컨테이너를 멈추는 CommonContainerStoppingErrorHandler가 있습니다.",
  ],
  tradeoffs: [
    "옮긴 메시지만으로는 실패 이유를 알 수 없을 수 있습니다. SQS redrive policy는 메시지를 그대로 옮기므로 컨슈머가 실패할 때 메시지 id와 예외를 로그에 남깁니다. 컨슈머가 직접 옮기는 방식은 맥락을 함께 싣습니다. Spring Kafka DeadLetterPublishingRecoverer는 원래 토픽, 파티션, 오프셋, 컨슈머 그룹, 예외를 헤더로 붙이고, 기본으로 <원래 토픽>-dlt의 같은 파티션에 보냅니다. Azure Service Bus는 직접 옮길 때 사유에 예외 종류를, 설명에 스택 트레이스를 넣으라고 권합니다.",
    "DLQ 보관 기간은 원본 큐보다 길게 둡니다. SQS 표준 큐는 옮겨도 처음 넣은 시각이 그대로라, 원본에서 1일 있던 메시지는 보관 기간 4일인 DLQ에서 3일 뒤 지워집니다. FIFO 큐는 옮길 때 시각이 새로 정해집니다. Azure Service Bus의 DLQ는 만료가 없고, 꺼내서 완료할 때까지 남습니다.",
    "DLQ 깊이에 알람을 겁니다. AWS는 DLQ 상태를 ApproximateNumberOfMessagesVisible로 보라고 하고, redrive policy가 옮긴 메시지는 NumberOfMessagesSent에 잡히지 않습니다. Kafka Connect에서 errors.tolerance=all만 켜면 실패한 레코드를 기본으로 로그도 없이 건너뛰므로, DLQ 토픽의 건수를 따로 세어 알람을 겁니다.",
    "재처리는 원인을 고친 뒤 속도를 제한해 합니다. SQS의 StartMessageMoveTask는 기본으로 원래 큐로 오래된 메시지부터 옮기고, 그 사이 들어온 새 메시지와 섞입니다. 옮긴 메시지는 새 메시지 id를 받으며, 옮기는 중에 거르거나 고칠 수 없습니다. 콘솔의 최대 속도는 초당 500개이고 AWS는 작은 값에서 시작하라고 합니다. 이미 처리된 메시지가 섞일 수 있으니 받는 쪽은 멱등 컨슈머(idempotent-consumer)로 만듭니다.",
    "DLQ로 옮기는 일도 실패할 수 있습니다. RabbitMQ는 기본으로 내부 publisher confirm 없이 다시 발행해 대상 큐를 못 쓰면 메시지를 잃을 수 있고, 지정한 dead-letter exchange가 없으면 조용히 버립니다. 쿼럼 큐는 confirm을 켠 최소 한 번 dead-lettering을 지원합니다. 컨슈머가 직접 DLQ에 쓸 때는 발행이 성공한 뒤에 오프셋을 커밋합니다.",
  ],
  cases: [
    {
      title: "Uber: 재시도 토픽과 DLQ 토픽",
      scenario:
        "보험료 차감 파이프라인의 실패 메시지를 본 흐름 밖으로 뺐습니다. 운전자 상해 보험(Driver Injury Protection) 보험료를 운행마다 차감하는 파이프라인입니다. 컨슈머는 정해진 횟수만큼 재시도한 뒤 메시지를 다음 재시도 토픽에 넣고 오프셋을 커밋합니다. 재시도 단계마다 지연이 길어지고, 마지막 단계에서도 실패하면 DLQ 토픽으로 갑니다. DLQ 메시지는 첫 재시도 토픽에 다시 발행해 처리 흐름에 되돌립니다.",
      sourceLabel:
        "Uber Engineering: Building Reliable Reprocessing and Dead Letter Queues with Apache Kafka",
      sourceUrl: "https://www.uber.com/blog/reliable-reprocessing/",
    },
    {
      title: "Kafka Connect: errors.deadletterqueue.topic.name",
      scenario:
        "싱크 커넥터가 처리하지 못한 레코드를 DLQ 토픽에 씁니다. 보통 errors.tolerance=all과 함께 쓰지만, Kafka Connect 4.1.1에서는 none이어도 레코드를 DLQ에 쓴 뒤 태스크가 실패했습니다. 컨텍스트 헤더를 켜면 원래 토픽, 파티션, 오프셋과 예외가 __connect.errors.* 헤더로 붙습니다. 처음에는 변환과 컨버터 단계의 실패만 다뤘고, Kafka 2.6부터 ErrantRecordReporter로 싱크 태스크가 put()에서 실패한 레코드도 보냅니다. 소스 커넥터에는 DLQ가 없습니다.",
      sourceLabel: "Confluent blog: Kafka Connect Deep Dive, Error Handling and Dead Letter Queues",
      sourceUrl:
        "https://www.confluent.io/blog/kafka-connect-deep-dive-error-handling-dead-letter-queues/",
    },
    {
      title: "Azure Service Bus: 큐마다 붙은 DLQ",
      scenario:
        "따로 만들지 않아도 큐와 구독마다 DLQ 하위 큐가 있습니다. 전달 횟수가 MaxDeliveryCount(기본 10)를 넘으면 MaxDeliveryCountExceeded 사유로 옮기고, 이 동작은 끌 수 없습니다. DLQ에서는 만료가 적용되지 않고 자동으로 지워지지 않습니다. Service Bus Explorer로 메시지를 보고 고쳐 다시 보낼 수 있습니다.",
      sourceLabel: "Microsoft Learn: Service Bus dead-letter queues",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues",
    },
    {
      title: "RabbitMQ: dead-letter exchange와 쿼럼 큐 delivery-limit",
      scenario:
        "dead-letter된 메시지를 다른 exchange로 다시 발행합니다. 사유는 requeue=false 거절, TTL 만료, 큐 길이 제한, 쿼럼 큐의 delivery-limit 초과입니다. 쿼럼 큐는 4.0부터 delivery-limit 기본값이 20이고, 넘긴 메시지는 DLX가 있으면 옮기고 없으면 버립니다. 4.3부터 basic.nack으로 되돌린 전달은 횟수에 세지 않으므로, 반복 실패를 넘기려면 basic.reject를 씁니다. 옮긴 메시지의 x-death 헤더에는 큐, 사유, 횟수, 시각이 쌓입니다.",
      sourceLabel: "RabbitMQ docs: Dead Letter Exchanges",
      sourceUrl: "https://www.rabbitmq.com/docs/dlx",
    },
  ],
  alternatives: [
    {
      name: "재시도",
      slug: "retry",
      reason:
        "실패가 일시적이면 먼저 재시도합니다. DLQ는 정해진 횟수를 다 쓴 뒤의 행선지라 둘은 함께 씁니다.",
    },
    {
      name: "지수 백오프",
      slug: "exponential-backoff",
      reason:
        "같은 메시지를 바로 다시 받지 않게 재시도 간격을 늘립니다. 하류 장애가 지나가길 기다리는 동안 정상 메시지가 DLQ로 몰리는 일을 줄입니다.",
    },
    {
      name: "독 메시지",
      slug: "poison-message",
      reason:
        "DLQ가 다루는 장애입니다. 처리할 때마다 실패하는 메시지가 재시도되며 소비를 막습니다.",
    },
    {
      name: "멱등 컨슈머",
      slug: "idempotent-consumer",
      reason: "DLQ에서 재처리한 메시지가 이미 반영된 것이어도 한 번만 반영되게 합니다.",
    },
  ],
};
