import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/transactional-outbox.tsv
export const guide: PatternGuide = {
  whenToUse: [
    "커밋된 변경의 메시지가 빠지면 안 됩니다. DB 변경을 다른 서비스에 메시지로 알려야 하는 경우입니다.",
    "DB와 브로커를 2PC로 묶을 수 없거나 묶기 싫습니다. 둘 중 하나가 2PC를 지원하지 않을 수 있고, 지원해도 서비스가 둘 모두에 묶입니다",
    "사가처럼 단계마다 커밋과 발행을 함께 보장해야 합니다. 각 단계의 로컬 트랜잭션 커밋과 다음 단계로의 발행이 둘 다 일어나야 합니다.",
  ],
  whenNotToUse: [
    "가끔 빠져도 되는 알림이나 지표입니다. 아웃박스 테이블, 릴레이, 중복 처리의 운영 비용이 더 큽니다",
    "다른 서비스가 같은 요청 안에서 변경을 봐야 합니다. 메시지는 커밋 뒤 비동기로 나가 릴레이 지연만큼 늦습니다",
    "이벤트 소싱처럼 저장한 이벤트가 곧 상태의 원본입니다.",
  ],
  tradeoffs: [
    "전달은 최소 한 번(at-least-once)입니다. 릴레이는 브로커 ack를 받은 뒤 발행을 기록하고(폴링은 sent_at, CDC는 읽은 로그 위치), 그 사이에 죽으면 재시작 후 같은 메시지를 다시 보냅니다. 기록을 먼저 하면 메시지를 잃으므로 순서를 바꾸지 않습니다.",
    "컨슈머가 중복을 거릅니다. 메시지 id를 업무 변경과 같은 트랜잭션으로 처리 기록 테이블에 넣고, 이미 있는 id면 건너뜁니다. 오프셋 커밋 전에 죽어도 메시지가 다시 오므로 아웃박스가 아니어도 필요합니다.",
    "이중 쓰기는 두 방향으로 어긋납니다. 아웃박스 없이 DB와 브로커에 따로 쓰는 방식입니다. 커밋 후 발행하면 그 사이에 죽을 때 메시지가 사라지고 다시 보낼 기록도 없습니다. 트랜잭션 안에서 먼저 발행하면 롤백 때 없는 주문의 메시지가 이미 나가 있습니다.",
    "폴링과 로그 테일링은 지연, 순서, DB 의존이 다릅니다. 폴링 릴레이(polling publisher)는 어느 SQL DB에서나 동작하지만 폴링 간격만큼 늦고, 동시 트랜잭션이 행 순서와 다르게 커밋될 수 있어 순서를 지키기 어렵습니다. 로그 테일링(transaction log tailing, CDC)은 커밋 순서대로 읽지만 MySQL binlog, PostgreSQL WAL, DynamoDB Streams처럼 DB마다 방법이 다릅니다.",
    "Debezium Outbox Event Router는 정해진 열을 읽습니다. 이 SMT의 기본 열은 id, aggregatetype, aggregateid, payload입니다. aggregatetype이 토픽 outbox.event.<aggregatetype>을 정하고, aggregateid는 메시지 키, id는 헤더 id가 됩니다. type 열은 table.fields.additional.placement로 헤더나 봉투에 넣습니다.",
    "CDC로 읽는 테이블에서는 sent_at을 갱신하지 않습니다. Outbox Event Router는 INSERT만 온다고 가정해 DELETE는 걸러 내고, UPDATE는 table.op.invalid.behavior(warn, error, fatal, 기본 warn)에 따라 로그를 남기고 건너뛰거나 fatal이면 커넥터를 멈춥니다.",
    "순서는 집합체(aggregate) 단위로만 지켜집니다. aggregateid를 Kafka 메시지 키로 쓰면 한 주문의 이벤트가 한 파티션에서 순서대로 소비됩니다. 폴링 릴레이 여럿이 행을 나눠 가져가면 이 순서가 깨질 수 있어 예제는 릴레이를 하나만 둡니다.",
    "보낸 행은 지워야 테이블이 커지지 않습니다. 폴링 릴레이는 sent_at이 찬 행을 주기적으로 지웁니다. CDC는 같은 트랜잭션에서 INSERT 직후 DELETE해 테이블을 비워 둘 수 있습니다. 릴레이는 로그의 INSERT를 읽고 SMT는 DELETE를 버립니다.",
    "PostgreSQL 복제 슬롯이 디스크를 채울 수 있습니다. CDC의 복제 슬롯은 커넥터가 읽지 않은 WAL을 남겨 둬서, 커넥터가 오래 멈추면 디스크가 찹니다. 쓰지 않는 슬롯은 지웁니다.",
    "PostgreSQL에서는 테이블 없이 WAL에만 쓸 수도 있습니다. pg_logical_emit_message()를 쓰는 변형입니다. transactional을 true로 주면 현재 트랜잭션에 포함되고, Debezium PostgreSQL 커넥터가 pgoutput과 PostgreSQL 14 이상에서 message 이벤트로 읽습니다. 지울 테이블이 없지만 Outbox Event Router는 쓸 수 없습니다.",
  ],
  cases: [
    {
      title: "Debezium 예제: 주문 서비스와 배송 서비스",
      scenario:
        "주문과 아웃박스 이벤트를 한 트랜잭션에 저장합니다. order-service가 JPA로 저장하고 아웃박스 행은 바로 지웁니다. Debezium이 PostgreSQL 로그의 INSERT를 Kafka로 보내고, shipment-service는 처리한 이벤트 UUID를 자기 DB에 기록해 중복을 거릅니다.",
      sourceLabel: "Debezium Blog: Reliable Microservices Data Exchange With the Outbox Pattern",
      sourceUrl:
        "https://debezium.io/blog/2019/02/19/reliable-microservices-data-exchange-with-the-outbox-pattern/",
    },
    {
      title: "Clear Street",
      scenario:
        "이름이 events로 끝나는 테이블을 아웃박스로 씁니다. 이 PostgreSQL 테이블에 메시지 행을 커밋하면 Debezium이 그 테이블만 읽습니다. 직접 만든 변환(EventConverter, EventRouter)이 Avro 메시지를 꺼내 partition 열이 정한 Kafka 파티션에 보냅니다. Kafka 발행은 최소 한 번이라고 밝혔고, 2018년에 만들어 약 2년 운영했습니다.",
      sourceLabel: "Clear Street: Designing Clear Street's First Transactional Outbox Pattern",
      sourceUrl: "https://www.clearstreet.io/insights/transactional-outboxes",
    },
    {
      title: "SeatGeek",
      scenario:
        "아웃박스 테이블 대신 WAL에 직접 씁니다. PostgreSQL, Debezium, Kafka를 쓰고, 이벤트는 pg_logical_emit_message()로 남깁니다. 내장 Outbox Event Router는 테이블을 전제하므로 스키마 레지스트리를 지원하는 SMT를 만들었습니다.",
      sourceLabel: "SeatGeek: The Transactional Outbox Pattern",
      sourceUrl: "https://chairnerd.seatgeek.com/transactional-outbox-pattern",
    },
    {
      title: "Zalando Payments: 테이블 변경 스트림을 아웃박스로",
      scenario:
        "업무 테이블의 DynamoDB Streams를 아웃박스로 삼았습니다. Order Store는 DynamoDB 쓰기와 Nakadi 발행을 따로 하다가 이 방식으로 바꿨습니다. 별도 메시지 없이 Lambda가 변경 전후 항목으로 이벤트를 만들어 발행하므로 로그 테일링에 가깝습니다. 실패하면 재시도 후 SQS 데드 레터 큐에 넣고, 순서는 보장하지 않습니다.",
      sourceLabel:
        "Zalando Engineering: Utilizing Amazon DynamoDB and AWS Lambda for Asynchronous Event Publication",
      sourceUrl:
        "https://engineering.zalando.com/posts/2022/02/transactional-outbox-with-aws-lambda-and-dynamodb.html",
    },
  ],
  alternatives: [
    {
      name: "2단계 커밋",
      slug: "two-phase-commit",
      reason:
        "발행까지 동기로 원자적이어야 할 때 씁니다. DB와 브로커가 모두 XA 같은 분산 트랜잭션을 지원해야 합니다. 참여자는 prepare 단계부터 잠금을 잡고, 결정 전까지 바뀐 데이터를 내보내지 못합니다.",
    },
    {
      name: "이벤트 소싱",
      slug: "event-sourcing",
      reason:
        "상태를 이벤트의 연속으로 저장해도 될 때 씁니다. 저장한 이벤트가 곧 발행할 메시지라 이중 쓰기가 없습니다.",
    },
    {
      name: "변경 데이터 캡처",
      slug: "change-data-capture",
      reason:
        "업무 테이블의 변경을 그대로 내보내도 될 때 씁니다. 그러면 내부 테이블 구조가 컨슈머와의 계약이 됩니다. 계약을 따로 두려면 아웃박스 테이블을 CDC로 읽습니다.",
    },
  ],
};
