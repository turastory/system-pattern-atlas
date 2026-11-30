import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/transactional-outbox.tsv
export const guide: PatternGuide = {
  whenToUse: [
    "DB에 업무 데이터를 쓰면서 그 변경을 다른 서비스에 메시지로 알려야 하고, 커밋된 변경의 메시지가 빠지면 안 될 때",
    "DB와 메시지 브로커를 2PC 같은 분산 트랜잭션으로 묶을 수 없거나 묶고 싶지 않을 때. DB나 브로커가 2PC를 지원하지 않을 수 있고, 지원해도 서비스가 둘 모두에 묶입니다",
    "사가처럼 로컬 트랜잭션을 커밋하고 다음 단계에 메시지를 보내는 흐름에서, 각 단계가 커밋과 발행을 함께 보장해야 할 때",
  ],
  whenNotToUse: [
    "메시지가 가끔 빠져도 되는 알림이나 지표일 때. 아웃박스 테이블, 릴레이, 중복 처리를 운영하는 비용이 더 큽니다",
    "다른 서비스가 변경을 같은 요청 안에서 바로 봐야 할 때. 메시지는 커밋 뒤 비동기로 나가므로 다른 서비스는 릴레이 지연만큼 늦게 봅니다",
    "이벤트 소싱처럼 이벤트 저장 자체가 상태의 원본일 때. 저장한 이벤트를 그대로 발행하면 되므로 아웃박스가 따로 필요 없습니다",
  ],
  tradeoffs: [
    "전달은 최소 한 번(at-least-once)입니다. 릴레이는 브로커가 ack한 뒤에 발행했다고 기록합니다(폴링 릴레이는 sent_at, CDC 릴레이는 읽은 로그 위치). 둘 사이에서 죽으면 재시작한 릴레이가 같은 메시지를 다시 발행합니다. 기록을 먼저 하면 기록과 발행 사이에서 죽을 때 메시지를 잃으므로 순서를 바꾸면 안 됩니다.",
    "그래서 컨슈머가 중복을 걸러야 합니다. 메시지 id를 처리 기록 테이블에 업무 변경과 같은 트랜잭션으로 넣고, 이미 있는 id면 건너뜁니다. 컨슈머가 처리한 뒤 오프셋을 커밋하기 전에 죽어도 같은 메시지가 다시 오므로, 아웃박스가 아니어도 필요한 처리입니다.",
    "아웃박스 없이 따로 쓰면(이중 쓰기) 두 가지가 어긋납니다. 커밋 후 발행하면 커밋과 발행 사이에서 죽을 때 메시지가 사라지고, 다시 보낼 기록도 남지 않습니다. 트랜잭션 안에서 먼저 발행하면 그 뒤 롤백될 때 없는 주문의 메시지가 이미 나가 있습니다.",
    "릴레이는 두 가지입니다. 폴링 릴레이(polling publisher)는 어느 SQL DB에서나 동작하지만 폴링 간격만큼 늦고, 순서를 지키기 까다롭습니다. 동시 트랜잭션은 아웃박스 행의 순서와 다른 순서로 커밋될 수 있기 때문입니다. 로그 테일링(transaction log tailing, CDC)은 커밋된 순서대로 읽지만 MySQL binlog, PostgreSQL WAL, DynamoDB Streams처럼 DB마다 다른 방법이 필요합니다.",
    "Debezium Outbox Event Router(SMT)는 기본으로 id, aggregatetype, aggregateid, payload 열을 씁니다. aggregatetype 값으로 토픽 outbox.event.<aggregatetype>을 정하고, aggregateid를 메시지 키로, id를 헤더 id로 넣습니다. 문서의 기본 테이블에 있는 type 열은 table.fields.additional.placement로 헤더나 봉투에 넣습니다.",
    "Outbox Event Router는 아웃박스 테이블에 INSERT만 온다고 가정합니다. DELETE는 걸러 내고, UPDATE는 table.op.invalid.behavior(warn, error, fatal, 기본 warn)에 따라 로그를 남기고 건너뛰거나 fatal이면 커넥터를 멈춥니다. 그래서 CDC로 읽는 테이블에는 폴링 릴레이처럼 sent_at을 갱신하지 않습니다.",
    "순서는 집합체(aggregate) 단위로만 지켜집니다. aggregateid를 Kafka 메시지 키로 쓰면 한 주문의 이벤트가 한 파티션에 들어가 그 안에서 순서대로 소비됩니다. 폴링 릴레이를 여러 개 돌려 행을 나눠 가져가면 이 순서가 깨질 수 있어 예제는 릴레이를 하나만 둡니다.",
    "보낸 행은 지워야 테이블이 계속 커지지 않습니다. 폴링 릴레이면 sent_at이 찬 행을 주기적으로 지웁니다. CDC면 같은 트랜잭션에서 INSERT 직후 DELETE해 테이블을 비워 둘 수 있습니다. 로그에는 INSERT가 남아 릴레이가 읽고, SMT는 DELETE를 버립니다.",
    "PostgreSQL에서 CDC를 쓰면 복제 슬롯이 커넥터가 아직 읽지 않은 WAL을 지우지 못하게 붙잡습니다. 커넥터가 오래 멈추면 디스크가 찹니다. 쓰지 않는 슬롯은 지웁니다.",
    "PostgreSQL에서는 테이블 없이 pg_logical_emit_message()로 메시지를 WAL에만 쓰는 변형도 있습니다. transactional을 true로 주면 메시지가 현재 트랜잭션의 일부가 되고, Debezium PostgreSQL 커넥터는 pgoutput 플러그인과 PostgreSQL 14 이상에서 이를 message 이벤트로 읽습니다. 지울 테이블이 없는 대신 Outbox Event Router는 쓸 수 없습니다.",
  ],
  cases: [
    {
      title: "Debezium 예제: 주문 서비스와 배송 서비스",
      scenario:
        "order-service가 JPA로 주문과 아웃박스 이벤트를 한 트랜잭션에 저장하고 아웃박스 행은 바로 지웁니다. Debezium이 PostgreSQL 로그의 INSERT를 Kafka로 보내고, shipment-service는 처리한 이벤트 UUID를 자기 DB의 테이블에 기록해 최소 한 번 전달로 생기는 중복을 거릅니다.",
      sourceLabel: "Debezium Blog: Reliable Microservices Data Exchange With the Outbox Pattern",
      sourceUrl:
        "https://debezium.io/blog/2019/02/19/reliable-microservices-data-exchange-with-the-outbox-pattern/",
    },
    {
      title: "Clear Street",
      scenario:
        "서비스가 PostgreSQL에서 이름이 events로 끝나는 테이블에 메시지 행을 커밋하면, Debezium이 그 테이블만 읽고, 직접 만든 변환(EventConverter, EventRouter)이 행에서 Avro 메시지를 꺼내 행의 partition 열이 정한 Kafka 파티션에 보냅니다. Kafka에는 최소 한 번 발행된다고 밝히며, 2018년에 만든 뒤 약 2년 동안 운영했습니다.",
      sourceLabel: "Clear Street: Designing Clear Street's First Transactional Outbox Pattern",
      sourceUrl: "https://www.clearstreet.io/insights/transactional-outboxes",
    },
    {
      title: "SeatGeek",
      scenario:
        "PostgreSQL, Debezium, Kafka로 아웃박스를 구현하면서 아웃박스 테이블 대신 pg_logical_emit_message()로 이벤트를 WAL에 직접 씁니다. 내장 Outbox Event Router는 아웃박스 테이블을 전제하므로 스키마 레지스트리를 지원하는 SMT를 직접 만들었습니다.",
      sourceLabel: "SeatGeek: The Transactional Outbox Pattern",
      sourceUrl: "https://chairnerd.seatgeek.com/transactional-outbox-pattern",
    },
    {
      title: "Zalando Payments: 테이블 변경 스트림을 아웃박스로",
      scenario:
        "DynamoDB에 쓰고 Nakadi에 따로 발행하던 Order Store를, 업무 테이블의 DynamoDB Streams를 아웃박스로 삼는 방식으로 바꿨습니다. 별도 메시지를 쓰지 않고 Lambda가 변경 전후 항목으로 이벤트를 만들어 발행하므로 로그 테일링에 가깝습니다. 실패하면 재시도한 뒤 SQS 데드 레터 큐에 넣고, 발행 순서는 보장하지 않습니다.",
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
        "DB와 브로커가 모두 XA 같은 분산 트랜잭션을 지원하고 발행까지 동기로 원자적이어야 할 때. 참여자는 prepare 단계에서 잠금을 잡고, 결정이 날 때까지 바뀐 데이터를 내보내지 못합니다.",
    },
    {
      name: "이벤트 소싱",
      slug: "event-sourcing",
      reason:
        "상태를 이벤트의 연속으로 저장해도 될 때. 저장한 이벤트가 곧 발행할 메시지라 이중 쓰기가 생기지 않습니다.",
    },
    {
      name: "변경 데이터 캡처",
      slug: "change-data-capture",
      reason:
        "업무 테이블의 변경을 그대로 내보내도 될 때. 아웃박스 없이 쓰면 내부 테이블 구조가 곧 컨슈머와의 계약이 되므로, 계약을 따로 두려면 아웃박스 테이블을 CDC로 읽습니다.",
    },
  ],
};
