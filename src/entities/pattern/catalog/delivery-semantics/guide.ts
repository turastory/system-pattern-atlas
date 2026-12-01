import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/delivery-semantics.tsv
// processor.properties는 research/verify/delivery-semantics가 Kafka 4.1.1 클라이언트로 확인합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "컨슈머가 오프셋을 언제 커밋할지 정할 때 따집니다. Kafka 문서는 위치를 저장한 뒤 처리하면 최대 한 번, 처리한 뒤 저장하면 최소 한 번이 된다고 설명합니다. 앞의 순서는 둘 사이에 죽으면 메시지를 잃고, 뒤의 순서는 같은 메시지를 다시 받습니다. 이 시뮬레이션에서 같은 지점에 죽으면 앞의 순서는 o-2 영수증이 0개, 뒤의 순서는 2개입니다.",
    "자동 커밋은 처리와 상관없이 위치를 옮깁니다. Kafka 컨슈머의 enable.auto.commit 기본값은 true이고, auto.commit.interval.ms(기본 5000ms)마다 위치를 커밋합니다. 처리가 끝난 시점에 커밋하려면 끄고 commitSync를 직접 부릅니다.",
    "프로듀서 재전송이 만드는 중복은 멱등 프로듀서가 막습니다. 브로커가 메시지를 쓰고 ack를 보내기 전에 죽으면, 프로듀서는 실패와 구분할 수 없어 다시 보내고 로그에 같은 메시지가 두 번 남습니다. Kafka 0.11부터 브로커는 프로듀서마다 id를 주고 시퀀스 번호로 중복을 거릅니다. enable.idempotence는 충돌하는 설정이 없으면 기본으로 켜집니다. 이 시뮬레이션에서 ack를 잃으면 끈 쪽은 p-1이 두 번, 켠 쪽은 한 번 기록됩니다.",
    "Kafka 안의 읽기와 쓰기는 트랜잭션으로 정확히 한 번이 됩니다. transactional.id를 둔 프로듀서가 출력 레코드와 입력 위치(sendOffsetsToTransaction)를 한 트랜잭션으로 커밋합니다. 위치는 트랜잭션이 커밋될 때만 커밋된 것으로 칩니다. 출력을 읽는 쪽은 isolation.level=read_committed로 커밋된 트랜잭션의 메시지만 받습니다.",
  ],
  whenNotToUse: [
    "Kafka의 정확히 한 번은 Kafka 밖의 효과를 덮지 않습니다. Confluent는 이 보장이 Kafka Streams 범위 안에서만 성립하고, 원격 호출이나 외부 저장소의 부수 효과는 포함하지 않는다고 설명합니다. Kafka 문서도 다른 대상 시스템에는 그 시스템의 협조가 필요하다고 합니다. 이 시뮬레이션의 transactional 모드에서 커밋 전에 죽으면 영수증은 하나만 보이지만 메일은 두 번 나갑니다.",
    "read_committed가 아닌 컨슈머에게는 중단된 트랜잭션도 보입니다. isolation.level의 기본값은 read_uncommitted이고, 이때 poll()은 중단된 트랜잭션의 메시지까지 돌려줍니다. 출력 토픽을 읽는 모든 컨슈머가 설정을 바꿔야 합니다.",
    "멱등 프로듀서는 한 세션 안의 재시도만 거릅니다. KafkaProducer 문서는 멱등성이 한 세션 안에서 보낸 메시지에만 보장된다고 합니다. 애플리케이션이 재시작 뒤 같은 내용을 다시 보내면 전송 계층에는 다른 메시지로 보입니다. Saltzer와 동료들은 이런 중복은 애플리케이션만 알아볼 수 있다고 지적합니다.",
  ],
  tradeoffs: [
    "최소 한 번 전달에 멱등 처리를 더하는 것이 기본 조합입니다. Kafka는 따로 설정하지 않으면 최소 한 번을 보장하고, SQS 표준 큐 문서는 같은 메시지를 다시 받아도 되게 애플리케이션을 멱등하게 만들라고 합니다. 종단 간 원칙 논문은 애플리케이션이 어차피 중복을 걸러야 하면 그 장치가 네트워크의 중복도 함께 거른다고 봅니다. 처리 기록 테이블은 멱등 컨슈머(idempotent-consumer) 항목에 있습니다.",
    "트랜잭션은 읽는 쪽 지연을 늘립니다. read_committed 컨슈머는 열린 트랜잭션의 첫 오프셋 앞까지만 읽고, 그 뒤의 메시지는 트랜잭션이 끝날 때까지 받지 못합니다. Kafka Streams는 exactly_once_v2에서 commit.interval.ms 기본값을 30000ms에서 100ms로 줄입니다. 코디네이터는 transaction.timeout.ms(기본 60000ms)보다 오래 열린 트랜잭션을 중단합니다.",
    "transactional.id는 인스턴스마다 다르고 재시작해도 같아야 합니다. initTransactions()는 같은 id를 쓰던 이전 인스턴스가 연 트랜잭션을 마무리합니다. 같은 id의 프로듀서가 둘이면 한쪽은 ProducerFencedException으로 더 쓰지 못합니다. 재시작마다 id가 바뀌면 이전 인스턴스가 연 트랜잭션은 transaction.timeout.ms가 지나야 코디네이터가 중단합니다.",
    "멱등 프로듀서에는 맞춰야 할 설정이 있습니다. acks=all, retries가 0보다 큰 값, max.in.flight.requests.per.connection이 5 이하여야 합니다. enable.idempotence=true를 명시하고 충돌하는 값을 주면 ConfigException으로 시작하지 못합니다. 명시하지 않았는데 충돌하는 값이 있으면 멱등성이 꺼진 채로 시작합니다.",
  ],
  cases: [
    {
      title: "Kafka Streams: processing.guarantee=exactly_once_v2",
      scenario:
        "설정 하나로 Streams 앱의 처리를 정확히 한 번으로 바꿉니다. 기본값은 at_least_once이고, exactly_once_v2는 브로커 2.5 이상이 필요하고, 기본 설정에서는 운영 권장값인 브로커 3대 이상이 있어야 합니다. 켜면 컨슈머는 read_committed로, 프로듀서는 멱등으로 설정되고 커밋 간격은 100ms가 됩니다.",
      sourceLabel: "Apache Kafka 4.1 docs: Configuring a Streams Application",
      sourceUrl: "https://kafka.apache.org/41/streams/developer-guide/config-streams/",
    },
    {
      title: "Apache Flink: TwoPhaseCommitSinkFunction",
      scenario:
        "외부 싱크까지 정확히 한 번을 넓히려고 2단계 커밋을 씁니다. Flink 1.4 전에는 정확히 한 번이 Flink 애플리케이션 안에만 해당했습니다. 싱크는 체크포인트 때 외부 트랜잭션을 미리 커밋하고, 체크포인트가 성공했다는 알림을 받은 뒤 커밋합니다. Kafka 0.11 프로듀서용 싱크가 이 구조로 만들어졌습니다.",
      sourceLabel: "Apache Flink blog: An Overview of End-to-End Exactly-Once Processing",
      sourceUrl:
        "https://flink.apache.org/2018/02/28/an-overview-of-end-to-end-exactly-once-processing-in-apache-flink-with-apache-kafka-too/",
    },
    {
      title: "Google Cloud Pub/Sub: exactly-once delivery",
      scenario:
        "구독 쪽 재전달만 막는 정확히 한 번 전달입니다. Pub/Sub이 정한 메시지 id 기준으로, 같은 리전 안에서, pull 구독에만 적용됩니다. ack 요청이 성공하면 다시 전달되지 않고, 실패하면 다시 전달될 수 있습니다. 발행 쪽 재시도로 생긴 중복은 메시지 id가 달라 그대로 전달됩니다.",
      sourceLabel: "Google Cloud docs: Exactly-once delivery",
      sourceUrl: "https://docs.cloud.google.com/pubsub/docs/exactly-once-delivery",
    },
    {
      title: "Amazon SQS: 표준 큐와 FIFO 큐",
      scenario:
        "FIFO 큐의 정확히 한 번 처리는 보내는 쪽 5분 중복 제거입니다. 표준 큐는 메시지 사본을 지우지 못한 서버가 있으면 같은 메시지를 다시 줄 수 있어 최소 한 번입니다. FIFO 큐는 5분 중복 제거 간격 안에 SendMessage를 재시도해도 중복을 넣지 않습니다. 중복 제거 id는 직접 주거나 본문의 SHA-256 해시로 만듭니다.",
      sourceLabel: "Amazon SQS Developer Guide: Exactly-once processing",
      sourceUrl:
        "https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-exactly-once-processing.html",
    },
  ],
  alternatives: [
    {
      name: "멱등 컨슈머",
      slug: "idempotent-consumer",
      reason:
        "효과가 DB나 외부 시스템에 남을 때 씁니다. 최소 한 번 전달을 받고, 처리한 메시지 id를 효과와 함께 기록해 중복을 건너뜁니다.",
    },
    {
      name: "트랜잭셔널 아웃박스",
      slug: "transactional-outbox",
      reason:
        "보내는 쪽이 DB 커밋과 발행 사이에서 메시지를 잃지 않게 할 때 씁니다. 릴레이는 최소 한 번 발행하므로 받는 쪽은 중복을 대비합니다.",
    },
    {
      name: "중복 처리",
      slug: "duplicate-processing",
      reason:
        "최소 한 번 전달을 멱등 처리 없이 쓰면 생기는 장애입니다. 같은 결제나 적립이 두 번 반영됩니다.",
    },
    {
      name: "종단 간 원칙",
      reason:
        "애플리케이션이 만든 중복은 전송 계층이 거르지 못한다는 설계 원칙입니다. 정확히 한 번 반영은 양 끝 애플리케이션이 맡습니다.",
    },
  ],
};
