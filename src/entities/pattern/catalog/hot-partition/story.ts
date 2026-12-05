import {
  BASE_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/hot-partition/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/hot-partition.tsv
// 기록한 실행: research/verify/hot-partition/run.sh (Redis 7.4.12, results.tsv, verifiedRun.ts)

/** One fixed run of the partition model, with the caption family it shows. */
export interface PartitionScene {
  readonly params: SimulationParams;
  readonly seed: number;
  readonly caption: "even" | "hot" | "range" | "split";
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** A model run, or "run" for the recorded Redis Cluster run. */
  readonly scene: PartitionScene | "run";
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const VIRAL = { ratePerSecond: 400, hotShare: 0.75, adaptive: true } as const;

export const SCENES = {
  even: { params: { ...BASE_PARAMS, hotShare: 0 }, seed: 2, caption: "even" },
  hot: { params: BASE_PARAMS, seed: 2, caption: "hot" },
  range: { params: { ...BASE_PARAMS, partitioning: "range" }, seed: 2, caption: "range" },
  adaptive: { params: { ...BASE_PARAMS, adaptive: true }, seed: 2, caption: "hot" },
  split: { params: { ...BASE_PARAMS, ...VIRAL, suffixes: 8 }, seed: 2, caption: "split" },
} as const satisfies Record<string, PartitionScene>;

/** The viral load without suffixes, which chapter 5's text compares against. */
export const VIRAL_UNSPLIT: PartitionScene = {
  params: { ...BASE_PARAMS, ...VIRAL },
  seed: 2,
  caption: "hot",
};

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "파티션 한도",
        gloss:
          "파티션 하나가 초당 처리할 수 있는 양입니다. DynamoDB에서는 파티션마다 읽기 3,000, 쓰기 1,000 단위입니다.",
      },
      {
        term: "핫 키",
        gloss:
          "다른 키보다 훨씬 많은 요청을 받는 키입니다. 그 키가 있는 파티션이 핫 파티션이 됩니다.",
      },
      {
        term: "단조 증가 키",
        gloss:
          "타임스탬프나 시퀀스처럼 새로 만들수록 커지는 키입니다. 범위로 나누는 저장소에서는 새 쓰기가 모두 마지막 구간에 갑니다.",
      },
      {
        term: "적응형 용량",
        gloss:
          "DynamoDB가 트래픽을 많이 받는 파티션의 처리량을 자동으로 올리는 기능입니다. 테이블 전체 용량과 파티션 최대를 넘지는 못합니다.",
      },
      {
        term: "쓰기 샤딩",
        gloss:
          "키 하나에 접미사를 붙여 여러 키로 나누고, 쓰기를 그 키들에 흩는 방법입니다. 읽을 때는 모든 접미사를 읽어 합칩니다.",
      },
      {
        term: "해시 슬롯",
        gloss:
          "Redis Cluster가 키를 나누는 단위입니다. 키의 CRC16을 16384로 나눈 나머지가 슬롯이고, 마스터마다 슬롯 일부를 맡습니다.",
      },
    ],
    chapters: [
      {
        keyword: "파티션 한도",
        title: "키를 해시해 파티션에 고르게 나누기",
        scene: SCENES.even,
        body: [
          "분산 저장소는 키를 기준으로 데이터를 파티션에 나눕니다. 파티션마다 처리량에도 따로 **파티션 한도**가 있습니다. DynamoDB의 파티션 하나는 초당 읽기 3,000 단위, 쓰기 1,000 단위까지 처리하도록 설계돼 있습니다. AWS는 테이블과 보조 인덱스의 모든 파티션 키에 활동이 고르게 퍼지도록 설계하라고 합니다.",
          "이 장면은 파티션 4개에 초당 100건씩 한도를 두고, 키 1,000개에 초당 300건을 씁니다. 이 시뮬레이션에서 키 해시가 고르게 퍼져 파티션마다 한도보다 적은 초당 100건 미만을 받고, 거절은 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "한 키의 요청은 늘 같은 파티션으로 갑니다. 그렇다면 키 하나가 유독 인기를 끌면 어떻게 될까요?",
        },
      },
      {
        keyword: "핫 키",
        title: "인기 키 하나가 한 파티션에 몰리기",
        scene: SCENES.hot,
        body: [
          "접근이 고르지 않으면 한 파티션이 다른 파티션보다 훨씬 많은 읽기와 쓰기를 받습니다. 이 파티션이 핫 파티션이고, 원인이 되는 키가 **핫 키**입니다. DynamoDB 문서는 기기가 많아도 한 기기가 유독 인기 있는 기기 ID를 고르지 않은 파티션 키의 예로 듭니다. 파티션 하나가 초당 읽기 3,000건이나 쓰기 1,000건을 넘게 받으면 그 파티션에서 스로틀링이 일어납니다.",
          "이 장면은 쓰기의 3분의 1을 인기 곡 song:7에 보냅니다. 이 시뮬레이션에서 그 키가 있는 파티션 4가 초당 약 150건을 받아 약 50건을 거절하고, 나머지 파티션은 한도의 절반 안팎에 머뭅니다. 테이블 전체로는 용량이 남는데도 거절이 생깁니다.",
          "Discord의 Cassandra 클러스터에서는 트래픽이 몰린 채널과 버킷 한 쌍이 핫 파티션을 만들었습니다. 그 노드의 지연이 오르자 같은 노드로 가는 다른 쿼리도 느려졌습니다. 순서를 위해 같은 키를 한 파티션에 모으는 [파티션 단위 순서 보장](partition-ordering)도 같은 쏠림을 만듭니다.",
        ],
        note: {
          kind: "limit",
          text: "인기 키가 없어도 키를 만드는 방식만으로 쏠림이 생깁니다. 새 키가 늘 지금까지의 어떤 키보다 크다면 어떻게 될까요?",
        },
      },
      {
        keyword: "단조 증가 키",
        title: "새 키가 늘 마지막 구간에 몰리기",
        scene: SCENES.range,
        body: [
          "Spanner와 Bigtable은 키 범위로 데이터를 서버에 나눕니다. 타임스탬프처럼 **단조 증가 키**를 키의 첫 부분에 두면 새 행이 모두 테이블 끝에 쓰입니다. Spanner 문서는 이때 서버 한 대가 모든 삽입을 받아 병목이 된다고 설명합니다. 분할이 커져 새 분할을 만들어도, 새 행은 다시 새 분할에 붙어 그 서버가 다음 핫스팟이 됩니다.",
          "이 장면은 파티션마다 id 구간을 맡기고 계속 커지는 id로 씁니다. 이 시뮬레이션에서 초당 300건이 모두 마지막 구간으로 가서 초당 200건이 거절되고, 나머지 세 파티션은 놉니다.",
          "Spanner는 UUID 버전 4, 비트를 뒤집은 시퀀스, 단조 값이 첫 키가 되지 않도록 키 순서 바꾸기를 권합니다. Bigtable은 타임스탬프 앞에 사용자 ID처럼 값이 다양한 필드를 두라고 합니다. 시간순 키의 장단점은 [시간순 ID](time-ordered-id) 항목에 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "키 설계를 바꾸려면 데이터를 다시 써야 합니다. 그렇다면 키는 그대로 두고 저장소가 남는 용량을 핫 파티션에 옮겨 줄 수는 없을까요?",
        },
      },
      {
        keyword: "적응형 용량",
        title: "남는 용량을 핫 파티션에 몰아주기",
        scene: SCENES.adaptive,
        body: [
          "DynamoDB의 **적응형 용량**은 트래픽을 많이 받는 파티션의 처리량을 자동으로, 바로 올립니다. 조건은 트래픽이 테이블 전체 용량과 파티션 최대 용량을 넘지 않는 것입니다. 문서의 예에서 쓰기 400단위를 파티션 4개가 100씩 나눠 받고, 파티션 4만 초당 150을 받습니다. 적응형 용량은 파티션 4가 150을 스로틀링 없이 받도록 올립니다. 모든 테이블에 추가 비용 없이 켜져 있습니다.",
          "인기 있는 항목이 한 파티션에 모여 있으면 DynamoDB는 파티션을 다시 나눠 그 항목들을 떼어 놓습니다. 한 항목에만 트래픽이 몰리면 그 항목 하나만 든 파티션을 만들 수도 있습니다. 쓰지 않은 용량을 최대 5분까지 모아 두는 버스트 용량도 짧은 급증을 받아 줍니다.",
          "이 장면은 2장과 같은 쓰기에 적응형 용량을 켭니다. 문서와 달리 이 시뮬레이션은 반응을 보이려고 0.5초마다 한도를 다시 정합니다. 이 시뮬레이션에서 파티션 4의 한도가 150 안팎으로 오르고 거절이 멈춥니다.",
        ],
        note: {
          kind: "limit",
          text: "항목 하나만 든 파티션도 파티션 최대를 넘지 못합니다. DynamoDB에서 그 상한은 읽기 3,000, 쓰기 1,000 단위입니다. 그렇다면 키 하나에 그보다 많은 쓰기가 몰리면 어떻게 할까요?",
        },
      },
      {
        keyword: "쓰기 샤딩",
        title: "키에 접미사를 붙여 나누기",
        scene: SCENES.split,
        body: [
          "키 공간을 넓혀 쓰기를 여러 파티션에 흩는 방법이 **쓰기 샤딩**입니다. DynamoDB 문서는 날짜 키 2014-07-09에 1부터 200까지의 무작위 수를 붙여 2014-07-09.1부터 2014-07-09.200까지로 나누는 예를 듭니다. 그날의 쓰기가 여러 파티션에 고르게 퍼져 병렬성과 전체 처리량이 오릅니다.",
          "무작위 접미사로 쓴 항목은 어느 접미사에 있는지 몰라 하나만 읽기 어렵습니다. 주문 ID처럼 읽을 때도 아는 속성에서 접미사를 계산하면 항목 하나를 바로 읽을 수 있습니다.",
          "이 장면은 song:7에 초당 300건, 나머지에 100건이 몰리고, 이 시뮬레이션의 파티션 최대는 250입니다. 접미사가 없으면 적응형 용량을 켜도 초당 약 70건이 거절됩니다. 접미사 8개로 나누자 네 파티션이 초당 약 100건씩 받고 거절이 사라집니다.",
        ],
        note: {
          kind: "cost",
          text: "그날의 항목을 모두 읽으려면 접미사마다 따로 쿼리하고 결과를 합쳐야 합니다. 읽기가 접미사 수만큼 팬아웃되므로 가장 느린 쿼리가 읽기 전체를 늦춥니다. 이 문제는 [꼬리 지연 증폭](tail-latency-amplification) 항목에서 다룹니다.",
        },
      },
      {
        keyword: "해시 슬롯",
        title: "Redis Cluster에서 핫 키 재기",
        scene: "run",
        body: [
          "Redis Cluster는 키 공간을 16384개의 **해시 슬롯**으로 나누고, 마스터마다 슬롯 일부를 맡깁니다. 키의 슬롯은 CRC16(key) mod 16384입니다. 키에 {}로 해시 태그를 두면 그 안의 문자열만 해시해 여러 키를 한 슬롯에 모읍니다. 접미사로 나눈 키를 해시 태그로 묶으면 다시 한 슬롯에 모이므로 쓰기 샤딩에는 쓰지 않습니다.",
          "이 장면은 Redis 7.4.12 마스터 3대에 각각 10ms마다 CPU 1ms를 주고 기록한 실행입니다. 초당 9,000번 INCR을 15초씩 보냈습니다. 키를 고르게 쓰면 마스터마다 약 4만 5천 번을 처리했습니다. 70%를 item:42 하나에 보내자 그 마스터가 108,126번을, 다른 두 마스터가 약 1만 3천 번씩 처리했습니다.",
          "핫 키의 p50은 2,628.4ms였고, 같은 마스터에 있는 다른 키도 p50 2,628.4ms로 똑같이 밀렸습니다. 다른 마스터의 키는 p50 0.9ms였습니다. 모든 쓰기가 응답을 받기까지 15초가 아니라 21초가 걸렸습니다. item:42#0부터 #15까지 접미사 16개로 나누자 p50이 1.2ms로 돌아왔습니다. 접미사 키 16개는 해시 슬롯에 따라 마스터 셋에 3, 5, 8개로 고르지 않게 나뉘었고, 8개를 받은 마스터가 60,791번을 처리했습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Partition limit",
        gloss:
          "How much one partition can serve per second. In DynamoDB each partition delivers up to 3,000 read units and 1,000 write units.",
      },
      {
        term: "Hot key",
        gloss:
          "A key that receives far more requests than the others. The partition that holds it becomes a hot partition.",
      },
      {
        term: "Monotonically increasing key",
        gloss:
          "A key that grows with every new row, such as a timestamp or a sequence. In stores split by key range, every new write goes to the last range.",
      },
      {
        term: "Adaptive capacity",
        gloss:
          "DynamoDB raising the throughput of partitions that receive more traffic, automatically. It cannot exceed the table's total capacity or the partition maximum.",
      },
      {
        term: "Write sharding",
        gloss:
          "Adding a suffix to one key so its writes spread over several keys. Reading it back means reading every suffix and merging.",
      },
      {
        term: "Hash slot",
        gloss:
          "The unit Redis Cluster splits keys by: CRC16 of the key modulo 16384. Each master serves a subset of the slots.",
      },
    ],
    chapters: [
      {
        keyword: "Partition limit",
        title: "Hash keys evenly across partitions",
        scene: SCENES.even,
        body: [
          "Distributed stores split data across partitions by key, and each partition has its own throughput **partition limit**. Every partition in a DynamoDB table is designed to deliver a maximum of 3,000 read units and 1,000 write units per second. AWS says to design for uniform activity across all partition keys in the table and its secondary indexes.",
          "This scene has 4 partitions limited to 100 writes a second each, and writes 300 a second over 1,000 keys. In this simulation the hashes spread evenly, each partition receives under its limit of 100 a second, and nothing is throttled.",
        ],
        note: {
          kind: "limit",
          text: "Every request for one key goes to the same partition. So what happens when one key becomes unusually popular?",
        },
      },
      {
        keyword: "Hot key",
        title: "One popular key lands on one partition",
        scene: SCENES.hot,
        body: [
          "When access is uneven, one partition receives far more reads and writes than the others. That is a hot partition, and the key behind it is a **hot key**. The DynamoDB guide lists a device ID where one device is by far more popular than all the others as a bad partition key. Throttling occurs if a single partition receives more than 3,000 reads or more than 1,000 writes per second.",
          "This scene sends a third of the writes to one popular song, song:7. In this simulation partition 4, which holds it, receives about 150 a second and throttles about 50, while the other partitions sit around half their limit. Writes are refused even though the table as a whole has capacity left.",
          "In Discord's Cassandra cluster, one channel and bucket pair with a large amount of traffic created a hot partition. As latency on that node rose, other queries to the same node slowed too. [Per-partition ordering](partition-ordering), which keeps one key on one partition for order, creates the same skew.",
        ],
        note: {
          kind: "limit",
          text: "Skew can come from how keys are made, with no popular key at all. So what happens when every new key is larger than any key before it?",
        },
      },
      {
        keyword: "Monotonically increasing key",
        title: "New keys always land on the last range",
        scene: SCENES.range,
        body: [
          "Spanner and Bigtable distribute data across servers by key range. With a **monotonically increasing key**, such as a timestamp, as the first key part, every new row is written to the end of the table. The Spanner docs explain that a single server then receives all the inserts and becomes a bottleneck. When the split grows and a new split is created, new rows go to the new split, and its server becomes the next hotspot.",
          "This scene gives each partition a range of ids and writes ever larger ids. In this simulation all 300 writes a second go to the last range, 200 a second are throttled, and the other three partitions sit idle.",
          "Spanner recommends UUID version 4, bit-reversed sequences, or swapping the key order so the monotonic value is not the first key part. Bigtable says to put a high-cardinality value such as a user ID before the timestamp. The trade-offs of time-ordered keys are in the [time-ordered ID](time-ordered-id) entry.",
        ],
        note: {
          kind: "limit",
          text: "Changing the key design means rewriting the data. So could the store move spare capacity to the hot partition and leave the keys as they are?",
        },
      },
      {
        keyword: "Adaptive capacity",
        title: "Give spare capacity to the hot partition",
        scene: SCENES.adaptive,
        body: [
          "DynamoDB **adaptive capacity** automatically and instantly increases throughput capacity for partitions that receive more traffic, provided traffic does not exceed the table's total capacity or the partition maximum. In the docs' example, 400 write units are shared by four partitions at 100 each, and partition 4 receives 150 a second. Adaptive capacity raises partition 4 so it can sustain 150 without throttling. It is enabled for every table at no additional cost.",
          "If popular items share a partition, DynamoDB rebalances partitions so they do not reside on the same one. If traffic goes consistently to a single item, it may give that item a partition of its own. Burst capacity, which retains up to five minutes of unused capacity, also absorbs short spikes.",
          "This scene runs the writes of chapter 2 with adaptive capacity on. Unlike the docs, this simulation sets new limits every 0.5 s so the change is visible. In this simulation partition 4's limit rises to about 150 and the throttling stops.",
        ],
        note: {
          kind: "limit",
          text: "A partition holding a single item still cannot exceed the partition maximum, which in DynamoDB is 3,000 read units and 1,000 write units. So what if one key receives more writes than that?",
        },
      },
      {
        keyword: "Write sharding",
        title: "Split a key with suffixes",
        scene: SCENES.split,
        body: [
          "**Write sharding** expands the key space so writes spread over more partitions. The DynamoDB guide adds a random number from 1 to 200 to the date key 2014-07-09, giving keys 2014-07-09.1 through 2014-07-09.200. The day's writes spread evenly across partitions, for better parallelism and higher overall throughput.",
          "With a random suffix it is hard to read one item, because the suffix it was written under is unknown. Calculating the suffix from an attribute the reader also knows, such as the order ID, lets a reader get one item directly.",
          "In this scene song:7 receives 300 writes a second and everything else 100, and the partition maximum in this simulation is 250. Without suffixes about 70 writes a second are throttled even with adaptive capacity. Split over 8 suffixes, the four partitions each receive about 100 a second and the throttling disappears.",
        ],
        note: {
          kind: "cost",
          text: "Reading all of the day's items means a query per suffix and merging the results. The read fans out over every suffix, so the slowest query delays the whole read. The [tail latency amplification](tail-latency-amplification) entry covers that problem.",
        },
      },
      {
        keyword: "Hash slot",
        title: "Measure a hot key on Redis Cluster",
        scene: "run",
        body: [
          "Redis Cluster splits the key space into 16384 **hash slots** and gives each master a subset. A key's slot is CRC16(key) mod 16384. A hash tag in {} hashes only the string inside, so several keys share one slot. Suffixed keys inside one hash tag would share a slot again, so write sharding does not use them.",
          "This scene is a recorded run on three Redis 7.4.12 masters, each given 1 ms of CPU every 10 ms, receiving 9,000 INCR a second for 15 s per scenario. With keys spread evenly each master served about 45,000. With 70% sent to the single key item:42, its master served 108,126 while the other two served about 13,000 each.",
          "The hot key's p50 was 2,628.4 ms, and the other keys on the same master were delayed just as much, also at p50 2,628.4 ms. Keys on the other masters had p50 0.9 ms. Every write had its answer after 21 s rather than 15. Split over 16 suffixes, item:42#0 to #15, p50 came back to 1.2 ms. By their hash slots the 16 suffixed keys fell unevenly, 3, 5 and 8 per master, and the master with 8 served 60,791.",
        ],
      },
    ],
  },
};
