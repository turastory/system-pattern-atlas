import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/idempotent-consumer.tsv
// processed_messages.sql과 TypeScript 예제는 research/verify/idempotent-consumer가 PostgreSQL 17.12에서 실행합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "최소 한 번 전달하는 브로커의 메시지를 처리할 때 씁니다. Kafka는 기본으로 최소 한 번 전달을 보장하고, 컨슈머가 처리 뒤 위치를 저장하기 전에 죽으면 새 프로세스가 이미 처리한 메시지를 다시 받습니다. Amazon SQS 표준 큐도 같은 메시지를 두 번 이상 줄 수 있으니 애플리케이션을 멱등하게 만들라고 합니다. 이 시뮬레이션에서 m-2를 커밋한 뒤 ack 전에 죽으면, 기록 없이는 잔액이 180이 아니라 230이 됩니다.",
    "효과가 그 자체로 멱등하지 않은 메시지에 씁니다. 포인트 적립처럼 더하는 변경, 메일 발송, 결제 요청은 두 번 하면 결과가 달라집니다. Enterprise Integration Patterns는 중복 메시지를 명시적으로 걸러 내는 방법과 메시지 의미를 멱등하게 정하는 방법을 듭니다. 이 패턴은 앞의 방법입니다.",
    "브로커의 중복 제거가 보내는 쪽만 막을 때 씁니다. SQS FIFO 큐는 5분 중복 제거 간격 안의 SendMessage 재시도로 생기는 중복을 막습니다. 그래도 컨슈머가 가시성 타임아웃 안에 메시지를 지우지 못하면 메시지가 다시 보여 다시 처리됩니다.",
  ],
  whenNotToUse: [
    "효과가 이미 멱등하면 처리 기록이 필요 없습니다. Kafka 문서는 메시지에 기본 키가 있으면 같은 메시지를 두 번 받아도 레코드를 같은 값으로 덮어쓸 뿐이라고 합니다. 이벤트가 새 상태와 버전을 담으면 버전이 커질 때만 갱신하는 조건부 UPDATE로 충분합니다. 이 시뮬레이션의 conditional-update 모드는 기록 없이 중복을 0행 갱신으로 넘깁니다.",
    "외부 시스템의 효과는 처리 기록과 한 트랜잭션에 묶이지 않습니다. 외부 API 호출이나 메일 발송은 DB 커밋과 함께 되돌릴 수 없습니다. 이때는 메시지 id에서 만든 값을 상대 API의 멱등 키로 넘깁니다.",
    "Kafka 안에서 읽고 쓰면 Kafka 트랜잭션을 씁니다. Kafka는 컨슈머 위치를 출력 토픽과 같은 트랜잭션으로 기록할 수 있고, 트랜잭션 프로듀서와 read_committed 컨슈머로 정확히 한 번 처리를 제공합니다. Kafka Streams가 이 방식을 씁니다.",
  ],
  tradeoffs: [
    "처리 기록과 효과는 같은 트랜잭션으로 커밋합니다. microservices.io는 트랜잭션을 시작한 뒤 메시지 id를 PROCESSED_MESSAGE 테이블에 넣으라고 하고, (subscriberId, messageID) 기본 키 때문에 이미 처리한 메시지는 INSERT가 실패합니다. 효과를 먼저 커밋하고 id를 따로 기록하면 그 사이에 죽을 때 중복이 남습니다. 이 시뮬레이션의 dedup-after-commit 모드가 이 경우입니다. 두 컨슈머가 같은 메시지를 함께 받아도 유일 키 때문에 하나만 반영되고, PostgreSQL에서 뒤 트랜잭션은 앞 트랜잭션이 끝날 때까지 기다렸다가 0행을 넣습니다.",
    "ack는 효과를 커밋한 뒤에 보냅니다. Kafka 문서는 위치를 먼저 저장하고 처리하면 최대 한 번, 처리하고 위치를 저장하면 최소 한 번이 된다고 설명합니다. 앞의 순서는 처리 전에 죽은 메시지를 잃고, 뒤의 순서는 중복을 남기므로 이 패턴과 함께 씁니다. SQS에서는 처리 뒤 DeleteMessage가 ack입니다.",
    "메시지 id는 생산자가 정한 값을 씁니다. NServiceBus는 사용자 지정 메시지 id를 쓰면 같은 메시지를 여러 번 보내도 보내는 쪽이 id를 같게 유지해야 한다고 합니다. 큐 시스템이 붙이는 id는 NServiceBus 메시지 id와 같다는 보장이 없습니다. 아웃박스 행의 id처럼 메시지를 만들 때 한 번 정한 값이 좋습니다.",
    "기록은 재전송이 올 수 있는 기간보다 오래 둡니다. 지운 id의 메시지가 다시 오면 새 메시지로 처리됩니다. NServiceBus 문서도 보관 기간이 메시지가 재시도될 수 있는 최대 시간보다 길어야 한다고 하며, SQL 영속성은 기본으로 7일 동안 두고 1분마다 지웁니다. 컨슈머 오프셋을 과거로 되돌려 다시 읽을 계획이 있으면 그 범위도 보관 기간에 넣습니다. 이 시뮬레이션에서 retention이 재전송보다 짧으면 처리 기록이 있어도 잔액이 230이 됩니다.",
    "중복을 걸러도 순서는 바로잡히지 않습니다. Kafka는 한 파티션 안에서만 쓴 순서대로 읽게 보장하고, SQS 표준 큐는 메시지가 가끔 순서를 바꿔 도착할 수 있습니다. 순서가 중요하면 같은 집합체의 메시지를 같은 키로 보내거나, 버전이 커질 때만 갱신해 늦게 온 옛 이벤트를 무시합니다.",
  ],
  cases: [
    {
      title: "NServiceBus Outbox",
      scenario:
        "들어온 메시지의 id를 업무 데이터와 같은 트랜잭션에 기록합니다. 처리 전에 outbox 저장소에서 같은 MessageId를 찾아 있으면 건너뛰고, 없으면 핸들러의 업무 변경과 보낼 메시지의 outbox 기록을 한 트랜잭션에 커밋합니다. SQL 영속성은 이 기록을 기본 7일 보관하며, 보관 기간이 지난 뒤 온 중복은 처음 온 메시지처럼 처리됩니다.",
      sourceLabel: "Particular Software docs: Outbox, SQL Persistence Outbox",
      sourceUrl: "https://docs.particular.net/nservicebus/outbox/",
    },
    {
      title: "Powertools for AWS Lambda: SQS 레코드별 멱등 처리",
      scenario:
        "SQS 배치의 레코드를 messageId 기준으로 한 번만 처리합니다. 멱등 레코드를 DynamoDB 같은 별도 저장소에 두고, 처리 중인 같은 키가 오면 IdempotencyAlreadyInProgressError를 냅니다. 레코드는 기본 1시간 뒤 만료되고, 함수가 예외를 던지면 레코드를 지워 재시도가 다시 실행되게 합니다. 레코드가 업무 효과와 한 트랜잭션에 묶이지 않으므로, 효과를 낸 뒤 완료를 기록하기 전에 함수가 타임아웃되면 다음 재시도가 함수를 다시 실행합니다.",
      sourceLabel: "Powertools for AWS Lambda (TypeScript): Idempotency",
      sourceUrl: "https://docs.aws.amazon.com/powertools/typescript/latest/features/idempotency/",
    },
    {
      title: "Kafka Connect HDFS 커넥터: 데이터와 오프셋을 함께 저장",
      scenario:
        "처리 기록 테이블 대신 읽은 오프셋을 출력과 같은 곳에 씁니다. Kafka 문서는 HDFS에 데이터를 쓰는 Kafka Connect 커넥터가 읽은 오프셋을 데이터와 함께 저장해, 둘 다 갱신되거나 둘 다 갱신되지 않게 한다고 설명합니다. 출력 시스템이 2단계 커밋을 지원하지 않아도 됩니다.",
      sourceLabel: "Apache Kafka 4.1 docs: Design, Message Delivery Semantics",
      sourceUrl: "https://kafka.apache.org/41/design/design/",
    },
    {
      title: "Amazon SQS: 큐가 막는 중복과 남는 중복",
      scenario:
        "큐 종류와 상관없이 컨슈머 쪽 중복은 남습니다. 표준 큐는 같은 메시지를 두 번 이상 주거나 순서를 바꿔 줄 수 있습니다. FIFO 큐는 5분 안의 전송 중복을 막지만, 가시성 타임아웃(기본 30초) 안에 지우지 못한 메시지는 다시 보여 다른 컨슈머가 받을 수 있습니다.",
      sourceLabel: "Amazon SQS Developer Guide: Visibility timeout",
      sourceUrl:
        "https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html",
    },
  ],
  alternatives: [
    {
      name: "멱등 키",
      slug: "idempotency-key",
      reason:
        "중복이 메시지 재전송이 아니라 클라이언트의 API 재시도에서 올 때. 클라이언트가 보낸 키로 첫 응답을 저장해 돌려줍니다.",
    },
    {
      name: "전달 보장 수준",
      slug: "delivery-semantics",
      reason:
        "읽기와 쓰기가 모두 Kafka 안에서 끝날 때. 트랜잭션으로 오프셋과 출력을 함께 커밋해 정확히 한 번 처리를 얻습니다.",
    },
  ],
};
