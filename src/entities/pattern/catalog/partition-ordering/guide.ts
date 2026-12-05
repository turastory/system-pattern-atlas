import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/partition-ordering.tsv
// 기록한 실행: research/verify/partition-ordering/run.sh (Kafka 4.1.1, results.tsv)
export const guide: PatternGuide = {
  whenToUse: [
    "한 엔터티의 이벤트를 순서대로 반영해야 할 때. 주문이나 계좌, 행처럼 엔터티 id를 메시지 키로 주면 그 엔터티의 이벤트가 한 파티션에 모입니다. Kafka는 한 파티션을 읽는 컨슈머가 이벤트를 쓰인 순서 그대로 읽도록 보장합니다. Kafka 4.1.1에서 키 A, D, F, N의 이벤트 1, 2, 3을 섞어 보내자 키마다 1, 2, 3 순서로 읽혔습니다.",
    "순서와 병렬 처리를 함께 원할 때. 컨슈머 그룹 안에서 파티션 하나는 한 번에 한 컨슈머만 읽습니다. 토픽 전체의 순서를 지키려면 파티션이 하나여야 하고 처리량이 컨슈머 하나에 묶입니다. 키 단위 순서만 지키면 파티션마다 다른 컨슈머가 동시에 읽습니다.",
    "컨슈머가 키별 상태를 한곳에 모아 처리할 때. Kafka 설계 문서는 키로 파티션을 나누면 한 사용자의 데이터가 모두 같은 파티션에 가서, 컨슈머가 지역성을 가정하고 처리할 수 있다고 설명합니다.",
  ],
  whenNotToUse: [
    "키가 다른 이벤트 사이의 순서가 필요할 때. Kafka는 파티션 사이의 순서를 보장하지 않습니다. Kafka 4.1.1에서 키 A, D, F, N을 번갈아 보내고 컨슈머 하나로 읽자 D와 N을 모두 읽은 뒤 A와 F를 읽었습니다. 여러 키에 걸친 순서가 필요하면 그 이벤트들에 같은 키를 주거나 파티션을 하나로 둬야 합니다.",
    "파티션 수를 바꿔야 할 때. 파티션을 추가해도 이미 쓴 데이터는 옮겨지지 않고, hash(key) % 파티션 수 배정이 섞입니다. Kafka 4.1.1에서 3개를 4개로 늘리자 키 A부터 Z까지 26개 중 19개가 다른 파티션으로 옮겨 갔습니다. 옮겨 간 키의 새 이벤트는 옛 파티션에 남은 이벤트보다 먼저 처리될 수 있습니다.",
    "한 키에 이벤트가 몰릴 때. 그 키의 파티션만 밀리고 컨슈머를 늘려도 빨라지지 않습니다. Kafka 4.1.1에서 파티션 3개 토픽에 100건 중 60건을 키 A로 보내자 A의 파티션이 74건, 나머지가 12건과 14건을 받았습니다. Amazon Kinesis Data Streams는 샤드 하나의 쓰기를 초당 1,000건, 1MB로 제한합니다.",
    "언어가 다른 프로듀서가 해시 방식을 맞추지 않았을 때. 같은 키가 다른 파티션에 들어가 순서가 깨집니다. Java 프로듀서는 murmur2를 쓰고, librdkafka의 기본값 consistent_random은 CRC32를, Go 클라이언트 Sarama의 기본 해시 파티셔너는 FNV-1a를 씁니다. librdkafka는 partitioner=murmur2_random으로 Java 프로듀서와 맞출 수 있습니다.",
  ],
  cases: [
    {
      title: "Debezium: 기본 키를 메시지 키로",
      scenario:
        "행의 기본 키를 변경 이벤트의 키로 써서 한 행의 변경이 한 파티션에 모입니다. MySQL 커넥터의 이벤트 키 구조는 테이블의 기본 키 구조를 따르고, 기본 키가 없으면 유니크 키를 씁니다. message.key.columns 설정으로 키 열을 바꿀 수 있습니다.",
      sourceLabel: "Debezium Docs: Debezium connector for MySQL",
      sourceUrl: "https://debezium.io/documentation/reference/stable/connectors/mysql.html",
    },
    {
      title: "Amazon Kinesis Data Streams: 파티션 키와 샤드",
      scenario:
        "파티션 키의 MD5 해시로 레코드가 갈 샤드를 정합니다. 각 샤드는 한 번에 스트림 컨슈머 인스턴스 하나가 읽어 샤드 안의 순서를 지킵니다. 샤드마다 쓰기는 초당 1,000건, 1MB가 한도입니다.",
      sourceLabel: "Amazon Kinesis Data Streams Developer Guide: Terminology and concepts",
      sourceUrl: "https://docs.aws.amazon.com/streams/latest/dev/key-concepts.html",
    },
    {
      title: "Amazon SQS FIFO: 메시지 그룹 ID",
      scenario:
        "같은 메시지 그룹의 메시지는 한 번에 하나씩, 정해진 순서대로 처리됩니다. FIFO 큐에서 MessageGroupId가 Kafka의 메시지 키 역할을 합니다. 같은 그룹의 두 메시지가 동시에 처리되는 일은 없습니다.",
      sourceLabel: "Amazon SQS Developer Guide: FIFO queue key terms",
      sourceUrl:
        "https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-key-terms.html",
    },
    {
      title: "Confluent Parallel Consumer: 키 단위로 나눠 처리하기",
      scenario:
        "파티션을 늘리지 않고 한 파티션 안의 다른 키를 동시에 처리합니다. KEY 순서 모드는 키마다 처리 순서를 지키고, 앞의 오프셋이 모두 끝나기 전에는 오프셋을 커밋하지 않습니다. PARTITION 순서 모드에서는 느린 메시지 하나가 같은 파티션의 뒤 메시지를 막습니다.",
      sourceLabel: "GitHub: confluentinc/parallel-consumer, README",
      sourceUrl: "https://github.com/confluentinc/parallel-consumer",
    },
  ],
  alternatives: [
    {
      name: "변경 데이터 캡처",
      slug: "change-data-capture",
      reason:
        "DB 변경을 행 단위 순서로 내보낼 때 함께 씁니다. Debezium은 기본 키를 메시지 키로 써서 같은 행의 변경을 한 파티션에 모읍니다.",
    },
    {
      name: "멱등 컨슈머",
      slug: "idempotent-consumer",
      reason:
        "순서를 지켜도 재전달은 남을 때 함께 씁니다. 키마다 마지막으로 반영한 번호를 기억하면 다시 온 이벤트를 건너뛰고, 먼저 온 이벤트를 알아볼 수 있습니다.",
    },
    {
      name: "핫 파티션",
      slug: "hot-partition",
      reason:
        "키 단위 순서의 대가입니다. 순서를 위해 같은 키를 한 파티션에 몰면 인기 키의 파티션만 밀립니다.",
    },
  ],
};
