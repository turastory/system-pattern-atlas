import {
  DEFAULT_PARAMS,
  ROUND_ROBIN,
  type SimulationParams,
} from "@/entities/pattern/catalog/partition-ordering/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/partition-ordering.tsv (guide.ts와 같은 주장만 씁니다)

export interface OrderingScene {
  readonly params: SimulationParams;
  /** Show how many records wait behind each consumer. */
  readonly showWaiting?: boolean;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: OrderingScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** Key A takes 8 of 16 events: its partition gets twice the next one's load. */
export const HOT_WORKLOAD = [
  ["A", 1],
  ["D", 1],
  ["A", 2],
  ["F", 1],
  ["A", 3],
  ["N", 1],
  ["A", 4],
  ["D", 2],
  ["A", 5],
  ["F", 2],
  ["A", 6],
  ["N", 2],
  ["A", 7],
  ["D", 3],
  ["A", 8],
  ["F", 3],
].map(([key, seq]) => ({ key: key as string, seq: seq as number }));

export const SCENES = {
  single: { params: { ...DEFAULT_PARAMS, partitions: 1, processMs: [350] } },
  keyless: { params: { ...DEFAULT_PARAMS, keying: "none" } },
  keyed: { params: DEFAULT_PARAMS },
  idempotent: { params: { ...DEFAULT_PARAMS, failedSend: 0 } },
  grow: {
    params: {
      ...DEFAULT_PARAMS,
      growAt: 12,
      growTo: 4,
      workload: [...ROUND_ROBIN, ...["A", "D", "F", "N"].map((key) => ({ key, seq: 4 }))],
    },
  },
  hot: {
    params: { ...DEFAULT_PARAMS, processMs: [350, 350, 350], workload: HOT_WORKLOAD },
    showWaiting: true,
  },
} as const satisfies Record<string, OrderingScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "파티션",
        gloss:
          "토픽을 나눈 추가 전용 로그입니다. Kafka는 한 파티션의 이벤트를 쓰인 순서 그대로 읽게 보장합니다.",
      },
      {
        term: "컨슈머 그룹",
        gloss:
          "토픽을 나눠 읽는 컨슈머 묶음입니다. 그룹 안에서 파티션 하나는 한 번에 한 컨슈머만 읽습니다.",
      },
      {
        term: "스티키 파티셔너",
        gloss:
          "키 없는 레코드를 한 파티션에 batch.size 바이트 이상 보낸 뒤 다른 파티션으로 옮겨 가는 Java 프로듀서의 기본 동작입니다.",
      },
      {
        term: "메시지 키",
        gloss:
          "레코드가 갈 파티션을 정하는 값입니다. Java 프로듀서는 murmur2(key)를 파티션 수로 나눈 나머지를 씁니다.",
      },
      {
        term: "멱등 프로듀서",
        gloss:
          "enable.idempotence=true인 프로듀서입니다. 재시도해도 레코드를 한 번만, 보낸 순서대로 남깁니다.",
      },
      {
        term: "파티션 추가",
        gloss:
          "토픽의 파티션 수를 늘리는 일입니다. 이미 쓴 레코드는 그대로 두고 새 레코드부터 새 파티션 수로 나눕니다.",
      },
      {
        term: "핫 파티션",
        gloss:
          "인기 키가 몰려 다른 파티션보다 훨씬 많은 레코드를 받는 파티션입니다. 그 파티션의 컨슈머만 밀립니다.",
        slug: "hot-partition",
      },
    ],
    chapters: [
      {
        keyword: "파티션",
        title: "파티션 하나에 쓰고 차례로 읽기",
        scene: SCENES.single,
        body: [
          "Kafka 토픽은 여러 **파티션**으로 나뉘고, 이벤트는 그중 한 파티션 끝에 붙습니다. Kafka는 한 파티션을 읽는 컨슈머가 이벤트를 쓰인 순서 그대로 읽도록 보장합니다.",
          "이 장면은 파티션이 하나입니다. 주문 A, D, F, N의 이벤트 1, 2, 3이 보낸 순서대로 쌓이고, 컨슈머 c0이 같은 순서로 처리합니다.",
        ],
        note: {
          kind: "limit",
          text: "**컨슈머 그룹** 안에서 파티션 하나는 한 번에 한 컨슈머만 읽습니다. 파티션이 하나면 처리량이 컨슈머 하나에 묶입니다. 그렇다면 파티션을 여러 개로 나누면 어떨까요?",
        },
      },
      {
        keyword: "스티키 파티셔너",
        title: "키 없이 여러 파티션에 나눠 쓰기",
        scene: SCENES.keyless,
        body: [
          "키가 없는 레코드는 **스티키 파티셔너**가 받습니다. Java 프로듀서는 partitioner.class를 정하지 않으면 한 파티션에 batch.size 바이트 이상 보낸 뒤 다른 파티션으로 옮겨 갑니다. 이 시뮬레이션은 이를 단순화해 2건마다 다음 파티션으로 옮겨 갑니다.",
          "순서는 파티션 안에서만 지켜집니다. 이 시뮬레이션에서 주문 D의 이벤트 1은 p0에, 2는 p2에 들어갑니다. c0이 다른 컨슈머보다 두 배 느려 D2, F3, N3이 앞 이벤트보다 먼저 처리됩니다.",
        ],
        note: {
          kind: "limit",
          text: "한 주문의 이벤트가 여러 파티션에 흩어지면 처리 순서는 컨슈머 속도에 달립니다. 그렇다면 같은 주문의 이벤트를 늘 같은 파티션에 보내면 어떨까요? 그 기준이 **메시지 키**입니다.",
        },
      },
      {
        keyword: "메시지 키",
        title: "같은 키를 같은 파티션에 넣기",
        scene: SCENES.keyed,
        body: [
          "Kafka는 같은 키의 이벤트를 같은 파티션에 씁니다. Java 프로듀서(kafka-clients 4.1)는 직렬화한 키의 murmur2 해시를 파티션 수로 나눈 나머지로 파티션을 고릅니다. [CDC](change-data-capture)의 Debezium은 행의 기본 키를 메시지 키로 써서 한 행의 변경을 한 파티션에 모읍니다.",
          "Kafka 4.1.1에서 파티션 3개 토픽에 키 A, D, F, N을 보내자 A는 1번, D와 N은 0번, F는 2번 파티션에 들어갔습니다. 컨슈머 하나로 토픽 전체를 읽자 키마다 1, 2, 3 순서는 지켜졌고, D와 N을 모두 읽은 뒤 A, F를 읽었습니다. 키가 다른 이벤트끼리는 순서가 섞입니다.",
          "이 장면도 같은 파티션 배정입니다. 이 시뮬레이션에서 느린 c0은 D와 N을 늦게 처리하지만 어느 키도 순서가 어긋나지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "키가 같아도 프로듀서가 재시도하면 한 파티션 안에서 순서가 바뀔 수 있습니다. 같은 파티션에 보낸 두 배치 중 앞 배치가 실패해 재시도하는 사이 뒤 배치가 성공하면, 뒤 배치의 레코드가 먼저 기록될 수 있습니다. 이 재시도는 어떻게 막을까요?",
        },
      },
      {
        keyword: "멱등 프로듀서",
        title: "재시도가 순서를 바꾸지 못하게 하기",
        scene: SCENES.idempotent,
        body: [
          "Kafka 문서는 max.in.flight.requests.per.connection이 1보다 크고 enable.idempotence가 false이면 재시도 뒤 순서가 바뀔 위험이 있고, enable.idempotence가 true이면 순서가 지켜진다고 적습니다. **멱등 프로듀서**는 충돌하는 설정이 없으면 기본으로 켜집니다.",
          "이 장면에서 A1의 첫 전송이 실패합니다. 브로커는 순서 밖으로 온 A2를 받지 않고, 프로듀서는 A1을 다시 보낸 뒤 A2를 보냅니다. 이 시뮬레이션에서 멱등성을 끄면 A2가 먼저 기록되고 먼저 처리됩니다.",
        ],
        note: {
          kind: "cost",
          text: "멱등 프로듀서에는 acks=all, retries 0보다 큼, max.in.flight.requests.per.connection 5 이하가 필요합니다. kafka-clients 4.1.1은 6을 주자 최대 5여야 한다며 설정을 거부했습니다. 그런데 파티션 수를 바꾸면 키가 가는 파티션 자체가 바뀝니다. 그때는 어떻게 될까요?",
        },
      },
      {
        keyword: "파티션 추가",
        title: "파티션을 늘리면 옮겨 가는 키",
        scene: SCENES.grow,
        body: [
          "Kafka 문서는 **파티션 추가**가 이미 쓴 데이터를 옮기지 않는다고 적습니다. 키를 hash(key) % 파티션 수로 나눴다면 배정이 섞이고, 그 배정에 기대는 컨슈머가 흔들릴 수 있습니다.",
          "Kafka 4.1.1에서 토픽을 파티션 3개에서 4개로 늘리자 A는 1번에서 2번으로, D는 0번에서 1번으로 옮겨 갔고 F와 N은 그대로였습니다. 키 A부터 Z까지 26개 중 7개만 그대로였습니다.",
          "이 장면은 이벤트 4를 늘린 뒤에 보냅니다. 이 시뮬레이션에서 D4는 비어 있는 p1에 들어가, 느린 p0에서 기다리는 D3보다 먼저 처리됩니다.",
        ],
        note: {
          kind: "limit",
          text: "키 순서에 기대는 컨슈머가 있으면 파티션 수를 바꾸기 어렵습니다. 파티션 수를 고정해도 문제가 남습니다. 한 키에 이벤트가 몰리면 어떻게 될까요?",
        },
      },
      {
        keyword: "핫 파티션",
        title: "인기 키 하나에 밀리는 파티션",
        scene: SCENES.hot,
        body: [
          "한 키는 한 파티션에만 들어가므로, 인기 키가 있으면 그 파티션이 **핫 파티션**이 됩니다. 그룹 안에서 한 파티션은 한 컨슈머만 읽으므로 컨슈머를 늘려도 그 파티션은 빨라지지 않습니다.",
          "Kafka 4.1.1에서 파티션 3개 토픽에 레코드 100건 중 60건을 키 A로 보내자, A의 파티션 1이 74건, 0번이 12건, 2번이 14건을 받았습니다. 이 장면에서는 16건 중 8건이 키 A이고, 이 시뮬레이션에서 c1 앞에 레코드가 쌓입니다.",
          "Confluent Parallel Consumer의 KEY 순서 모드는 한 파티션 안의 다른 키를 동시에 처리하면서 키마다 순서를 지킵니다. 같은 키의 이벤트는 여전히 하나씩 처리합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Partition",
        gloss:
          "An append-only log that a topic is split into. Kafka guarantees that a partition's events are read in exactly the order they were written.",
      },
      {
        term: "Consumer group",
        gloss:
          "Consumers that split a topic between them. Within a group, each partition is read by exactly one consumer at a time.",
      },
      {
        term: "Sticky partitioner",
        gloss:
          "The Java producer's default for records without a key: it sends at least batch.size bytes to one partition, then moves to another.",
      },
      {
        term: "Message key",
        gloss:
          "The value that decides a record's partition. The Java producer uses murmur2(key) modulo the partition count.",
      },
      {
        term: "Idempotent producer",
        gloss:
          "A producer with enable.idempotence=true. Its retries leave each record once, in the order it was sent.",
      },
      {
        term: "Adding partitions",
        gloss:
          "Raising a topic's partition count. Records already written stay put; new records are spread over the new count.",
      },
      {
        term: "Hot partition",
        gloss:
          "A partition that gets far more records than the others because a popular key lands there. Only its consumer falls behind.",
        slug: "hot-partition",
      },
    ],
    chapters: [
      {
        keyword: "Partition",
        title: "Write to one partition, read it in turn",
        scene: SCENES.single,
        body: [
          "A Kafka topic is split into **partitions**, and an event is appended to one of them. Kafka guarantees that any consumer of a partition reads its events in exactly the order they were written.",
          "This scene has one partition. Events 1, 2 and 3 of orders A, D, F and N pile up in the order they were sent, and consumer c0 processes them in that order.",
        ],
        note: {
          kind: "limit",
          text: "Within a **consumer group**, each partition is read by exactly one consumer at a time. With one partition, throughput is capped at one consumer. So what if the topic had several partitions?",
        },
      },
      {
        keyword: "Sticky partitioner",
        title: "Spread over partitions, no key",
        scene: SCENES.keyless,
        body: [
          "Records without a key go to the **sticky partitioner**. With no partitioner.class set, the Java producer sends at least batch.size bytes to one partition, then moves to another. This simulation simplifies that to moving to the next partition every 2 records.",
          "Order holds only within a partition. In this simulation order D's event 1 lands in p0 and event 2 in p2, and c0 is twice as slow as the other consumers, so D2, F3 and N3 are processed before the events before them.",
        ],
        note: {
          kind: "limit",
          text: "Once one order's events are spread over partitions, the order they're processed in depends on the consumers' speed. So what if every event of an order always went to the same partition? That is what the **message key** decides.",
        },
      },
      {
        keyword: "Message key",
        title: "Same key, same partition",
        scene: SCENES.keyed,
        body: [
          "Kafka writes events with the same key to the same partition. The Java producer (kafka-clients 4.1) picks the partition as the murmur2 hash of the serialized key modulo the partition count. Debezium, a [CDC](change-data-capture) tool, uses the row's primary key as the message key, so one row's changes land in one partition.",
          "On Kafka 4.1.1, sending keys A, D, F and N to a topic with 3 partitions put A in partition 1, D and N in partition 0 and F in partition 2. One consumer reading the whole topic got every key in the order 1, 2, 3, and read all of D and N before A and F. Events of different keys interleave.",
          "This scene uses the same assignment. In this simulation the slow c0 handles D and N late, but no key goes out of order.",
        ],
        note: {
          kind: "limit",
          text: "Even with one key, producer retries can reorder a partition. If two batches go to one partition and the first fails and is retried while the second succeeds, the second batch's records may appear first. How do we stop that?",
        },
      },
      {
        keyword: "Idempotent producer",
        title: "Keep retries from reordering",
        scene: SCENES.idempotent,
        body: [
          "The Kafka docs say that with max.in.flight.requests.per.connection above 1 and enable.idempotence set to false there is a risk of reordering after a failed send, and that with enable.idempotence set to true ordering is preserved. The **idempotent producer** is on by default when no conflicting settings are set.",
          "In this scene the first send of A1 fails. The broker refuses A2, which arrives out of sequence, and the producer sends A1 again and then A2. In this simulation, with idempotence off, A2 is written and processed first.",
        ],
        note: {
          kind: "cost",
          text: "The idempotent producer needs acks=all, retries above 0 and max.in.flight.requests.per.connection at 5 or less. Given 6, kafka-clients 4.1.1 refused the settings, saying it must be at most 5. But changing the partition count changes the partition a key goes to. What happens then?",
        },
      },
      {
        keyword: "Adding partitions",
        title: "More partitions move keys",
        scene: SCENES.grow,
        body: [
          "The Kafka docs say **adding partitions** doesn't change the partitioning of existing data. If data is partitioned by hash(key) % number_of_partitions, the assignment is shuffled, which may disturb consumers that rely on it.",
          "On Kafka 4.1.1, growing the topic from 3 to 4 partitions moved A from partition 1 to 2 and D from 0 to 1; F and N stayed. Of the 26 keys A to Z, only 7 stayed.",
          "This scene sends event 4 after the growth. In this simulation D4 lands in the empty p1 and is processed before D3, which waits in the slow p0.",
        ],
        note: {
          kind: "limit",
          text: "With consumers that rely on key order, the partition count is hard to change. A fixed count still leaves a problem. What if one key gets most of the events?",
        },
      },
      {
        keyword: "Hot partition",
        title: "One popular key backs up a partition",
        scene: SCENES.hot,
        body: [
          "A key goes to one partition only, so a popular key makes its partition a **hot partition**. Within a group one partition is read by one consumer, so adding consumers doesn't speed it up.",
          "On Kafka 4.1.1, sending 100 records with 60 of them keyed A to a topic with 3 partitions gave A's partition 1 74 records, partition 0 12 and partition 2 14. In this scene 8 of 16 events have key A, and in this simulation records pile up in front of c1.",
          "Confluent Parallel Consumer's KEY ordering mode processes different keys of one partition at the same time while keeping each key in order. Events of the same key are still processed one at a time.",
        ],
      },
    ],
  },
};
