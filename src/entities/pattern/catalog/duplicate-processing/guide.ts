import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/duplicate-processing.tsv
// Kafka 동작은 research/verify/duplicate-processing가 Kafka 4.1.1에서 실행해 확인합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "배치가 max.poll.interval.ms를 넘기면 같은 배치를 또 처리합니다. Kafka 컨슈머가 이 시간(기본 300,000ms) 안에 poll()을 다시 부르지 않으면 스스로 그룹을 떠나고, 다른 컨슈머가 그 파티션을 마지막 커밋 위치부터 다시 읽습니다. 떠난 컨슈머는 이를 모른 채 배치를 끝까지 처리하고, 그 뒤 commitSync()가 CommitFailedException을 던집니다. Kafka 4.1.1에서 max.poll.records 3, 레코드당 1초, max.poll.interval.ms 2,500으로 돌리자 두 컨슈머가 약 19초 동안 o-1부터 o-3까지를 7번씩 결제했고, 커밋은 한 번도 성공하지 못했습니다.",
    "커밋 전에 죽은 컨슈머의 메시지는 다시 처리됩니다. Kafka 문서는 처리한 뒤 위치를 저장하기 전에 죽으면 다음 프로세스가 이미 처리한 메시지를 다시 받는다고 설명합니다. 죽은 컨슈머의 파티션은 session.timeout.ms(기본 45,000ms) 동안 하트비트가 없어야 다른 컨슈머로 넘어갑니다. 이 설정은 classic 그룹 프로토콜(4.1 기본값)에 쓰이고, consumer 프로토콜에서는 브로커의 group.consumer.session.timeout.ms(기본 45,000ms)가 정합니다. Kafka 4.1.1에서 두 건을 결제하고 커밋 전에 멈추게 하자, session.timeout.ms 6,000에서 6,998ms 뒤 다른 컨슈머가 같은 두 건을 다시 결제했습니다.",
    "SQS는 가시성 타임아웃이 지나면 같은 메시지를 다시 줍니다. 기본 가시성 타임아웃은 30초이고, 그 안에 지우지 못한 메시지는 다시 보여 다른 컨슈머가 받습니다. AWS 문서는 최소 한 번 전달 모델 때문에 가시성 타임아웃 안에서도 두 번 전달되지 않는다는 보장은 없다고 합니다.",
    "응답만 잃은 요청을 다시 보내도 두 번 실행됩니다. 서버는 처리를 마쳤는데 응답이 사라지면 보낸 쪽은 실패로 보고 다시 보냅니다. 클라이언트 재시도, 웹훅 재전송, 아웃박스 릴레이의 재발행이 모두 이 모양입니다.",
  ],
  whenNotToUse: [
    "두 번 반영해도 결과가 같으면 문제가 되지 않습니다. Kafka 문서는 메시지에 기본 키가 있으면 업데이트가 멱등한 경우가 많다고 합니다. 같은 값으로 덮어쓰는 upsert나 버전 조건부 UPDATE가 그렇습니다. 결제, 메일 발송, 카운터 증가처럼 더하는 효과만 이 장애가 됩니다.",
    "같은 메시지가 계속 실패하며 돌아오면 독 메시지입니다. 이 항목은 성공한 처리가 한 번 더 일어나는 경우입니다. 실패하는 메시지의 반복은 독 메시지(poison-message) 항목에서 다룹니다. 실패 전에 효과가 일부 나갔다면 두 문제가 함께 생깁니다.",
    "Kafka 토픽끼리 읽고 쓰는 처리는 트랜잭션으로 막습니다. Kafka는 컨슈머 위치를 출력 토픽과 같은 트랜잭션으로 쓸 수 있어 정확히 한 번 처리가 됩니다. 이 방법은 전달 보장 수준(delivery-semantics) 항목에 있습니다. 외부 결제 API나 메일처럼 Kafka 밖의 효과에는 쓸 수 없습니다.",
  ],
  tradeoffs: [
    "한 번 받은 레코드는 max.poll.interval.ms 안에 끝내야 합니다. max.poll.records(기본 500)에 레코드 하나의 최악 처리 시간을 곱한 값이 max.poll.interval.ms보다 작아야 합니다. Kafka 문서는 poll 한 번이 돌려주는 레코드 수를 max.poll.records로 줄이라고 안내합니다. 이 시뮬레이션에서 max.poll.records를 2로 내리거나 max.poll.interval.ms를 3,500으로 올리면 주문마다 한 번씩 결제하고 모두 커밋합니다.",
    "재전송은 막을 수 없으니 효과를 멱등하게 만듭니다. 주문 id에서 만든 멱등 키를 결제 API에 넘기면 같은 요청이 다시 와도 돈은 한 번만 움직입니다(멱등 키, 멱등 컨슈머 항목). 이 시뮬레이션에서 Idempotency-Key를 켜면 이중 결제는 0건이 되지만, 배치가 시간 안에 끝나지 않는 한 커밋은 여전히 실패하고 o-4 이후는 처리되지 않습니다.",
    "CommitFailedException은 배치 재처리의 신호입니다. Kafka 문서는 poll 간격을 넘긴 컨슈머가 그룹을 떠나 다른 컨슈머가 파티션을 넘겨받고, 그 컨슈머의 커밋이 CommitFailedException으로 실패할 수 있다고 설명합니다. 이 예외를 삼키면 같은 배치가 반복되는 동안 아무 경보도 울리지 않습니다. 예외 횟수와 리밸런스 횟수를 지표로 남깁니다.",
    "SQS 가시성 타임아웃은 처리 시간에 맞추고 연장합니다. AWS 문서는 메시지 처리에 걸리는 최대 시간으로 잡고, 길어지면 처리 중에 ChangeMessageVisibility로 늘리라고 합니다. 연장해도 처음 받은 때부터 12시간을 넘길 수 없습니다.",
    "자동 커밋은 처리 완료와 무관하게 위치를 저장합니다. enable.auto.commit의 기본값은 true이고, auto.commit.interval.ms(기본 5,000ms)마다 백그라운드에서 커밋합니다. 처리 뒤 직접 커밋하려면 enable.auto.commit=false로 두고 처리를 마친 다음 commitSync()를 부릅니다.",
  ],
  cases: [
    {
      title: "Segment: 클라이언트 재시도로 들어오는 중복",
      scenario:
        "응답을 못 받은 클라이언트가 같은 이벤트를 다시 보냈습니다. 특히 모바일 클라이언트는 네트워크 문제가 잦아, 4주 동안 받은 이벤트의 약 0.6%가 이미 받은 메시지였습니다. Segment는 클라이언트가 만든 messageId로 메시지를 파티셔닝하고, 워커마다 로컬 RocksDB에 id를 저장해 이미 본 id는 버렸습니다. 저장 용량으로 기간을 제한했기 때문에 부하가 크면 중복 제거 기간이 24시간보다 짧아질 수 있었습니다.",
      sourceLabel: "Segment (Twilio blog): Delivering billions of messages exactly once",
      sourceUrl: "https://www.twilio.com/en-us/blog/insights/exactly-once-delivery/",
    },
    {
      title: "Shopify 웹훅: 시간 초과 뒤 재전송",
      scenario:
        "웹훅을 받는 앱이 같은 알림을 두 번 이상 받을 수 있습니다. Shopify는 응답이 없거나 오류가 나면 4시간 동안 8번 다시 보내고, 요청 전체의 시간 제한은 5초입니다. 앱은 X-Shopify-Webhook-Id 헤더로 같은 전송을 가려냅니다.",
      sourceLabel: "Shopify Dev Docs: Ignore duplicate webhooks",
      sourceUrl: "https://shopify.dev/docs/apps/build/webhooks/ignore-duplicates",
    },
    {
      title: "Debezium: 커넥터 재시작 뒤 다시 나오는 변경 이벤트",
      scenario:
        "변경 데이터 캡처 커넥터가 죽으면 이미 보낸 이벤트를 다시 보냅니다. Debezium은 죽을 때 마지막 위치를 기록하지 못할 수 있어, 다시 시작하면 기록된 위치부터 이벤트를 다시 냅니다. FAQ는 소비하는 애플리케이션이 모든 이벤트를 보되 복구 중에는 일부를 중복으로 볼 수 있다고 안내합니다.",
      sourceLabel: "Debezium FAQ: Why must consuming applications expect duplicate events?",
      sourceUrl: "https://debezium.io/documentation/faq/",
    },
  ],
  alternatives: [
    {
      name: "멱등 키",
      slug: "idempotency-key",
      reason:
        "요청마다 키를 붙여 같은 키의 재요청에는 첫 결과를 돌려줍니다. 결제처럼 받는 쪽이 외부 API일 때 중복의 피해를 없앱니다.",
    },
    {
      name: "멱등 컨슈머",
      slug: "idempotent-consumer",
      reason:
        "처리한 메시지 id를 효과와 같은 트랜잭션에 기록해 재전송을 건너뜁니다. 효과가 컨슈머의 DB 안에 있을 때 씁니다.",
    },
    {
      name: "전달 보장 수준",
      slug: "delivery-semantics",
      reason:
        "최소 한 번, 최대 한 번, 정확히 한 번 가운데 무엇을 고르는지 다룹니다. 최소 한 번을 고르면 이 장애를 받는 쪽에서 감당해야 합니다.",
    },
    {
      name: "트랜잭셔널 아웃박스",
      slug: "transactional-outbox",
      reason:
        "DB 변경과 발행을 묶지만 릴레이는 최소 한 번 발행합니다. 받는 쪽은 아웃박스 행의 id로 중복을 걸러야 합니다.",
    },
  ],
};
