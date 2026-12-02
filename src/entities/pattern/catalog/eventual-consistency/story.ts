import {
  DEFAULT_PARAMS,
  type Params,
} from "@/entities/pattern/catalog/eventual-consistency/simulation";
import type { StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/eventual-consistency.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: Params;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  short: { ...DEFAULT_PARAMS, replicationDelayMs: 200 },
  one: DEFAULT_PARAMS,
  quorumWrite: { ...DEFAULT_PARAMS, writeConsistency: "QUORUM" },
  quorum: { ...DEFAULT_PARAMS, writeConsistency: "QUORUM", readConsistency: "QUORUM" },
  noRepair: {
    writeConsistency: "QUORUM",
    readConsistency: "QUORUM",
    replicationDelayMs: 1_200,
    readRepair: "NONE",
  },
} as const satisfies Record<string, Params>;

export const STORY: Record<Locale, readonly StoryChapter[]> = {
  ko: [
    {
      title: "쓰기가 멈추면 결국 같아진다",
      scene: SCENES.short,
      body: [
        "Werner Vogels의 정의가 널리 쓰입니다. 객체에 새 쓰기가 없으면 결국 모든 접근이 마지막으로 쓴 값을 돌려줍니다. 쓰기부터 모든 관찰자가 새 값을 보장받기까지를 불일치 구간이라고 부릅니다.",
        "이 장면에서 작성자는 한 키에 v1, v2를 쓰고, 쓰기는 세 복제본에 모두 갑니다. r2는 복제 지연만큼, r3는 두 배만큼 늦게 적용하고, 이 장면은 복제 지연을 200ms로 둡니다. 리더 A와 B는 0.3초마다 복제본 하나씩 읽습니다. 이 시뮬레이션에서 세 복제본은 2.3초에 v2로 같아집니다.",
      ],
      note: {
        kind: "limit",
        text: "Bailis와 Ghodsi는 이 보장이 언젠가 좋은 일이 일어난다는 활성 속성일 뿐이고, 그 전에 무엇을 읽을지는 막지 않는다고 설명합니다.",
      },
    },
    {
      title: "수렴하기 전에 읽으면",
      scene: SCENES.one,
      body: [
        "수렴 전에는 옛 값, 한 번 본 값보다 옛 값(단조 읽기 위반), 자기가 쓴 값이 없는 결과(자기 쓰기 읽기 위반)를 볼 수 있습니다. 쓰기 확인을 받은 직후의 읽기가 아직 쓰기를 받지 않은 복제본으로 가면 자기 쓰기를 못 봅니다.",
        "이 장면은 복제 지연 600ms에서 쓰기와 읽기를 모두 ONE으로 합니다. 이 시뮬레이션에서 읽기 26번 중 9번이 확인된 쓰기보다 옛 값입니다. 2번은 리더가 이미 본 값보다 옛 값이고, 작성자는 확인 100ms 뒤 r3에서 v0을 읽어 자기 쓰기를 못 봅니다. 장면의 뒤로 감은 이 세 번을 셉니다.",
      ],
      note: {
        kind: "limit",
        text: "Cassandra의 일관성 수준은 몇 개의 복제본이 답해야 하는지 정합니다. ONE은 하나만 기다립니다.",
      },
    },
    {
      title: "쓰기만 QUORUM으로 올리면",
      scene: SCENES.quorumWrite,
      body: [
        "Cassandra는 일관성 수준과 관계없이 쓰기를 모든 복제본에 보내고, 몇 개의 응답을 기다릴지만 정합니다. 일관성 수준은 무엇을 보는지를 바꾸고, 복제 메시지 속도는 바꾸지 않습니다.",
        "이 시뮬레이션에서 쓰기를 QUORUM으로 올려도 읽기가 ONE이면, 작성자는 확인 100ms 뒤 r3에서 v0을 읽습니다.",
      ],
      note: {
        kind: "limit",
        text: "읽기가 복제본 하나만 물으면, 확인된 쓰기를 받은 복제본을 묻는다는 보장이 없습니다.",
      },
    },
    {
      title: "R + W > N",
      scene: SCENES.quorum,
      body: [
        "복제 계수 3에서 QUORUM은 2개이고, 읽기와 쓰기를 모두 QUORUM으로 하면 적어도 한 복제본이 양쪽에 들어갑니다. Cassandra 문서는 이때 읽기가 확인된 쓰기를 본다고 설명합니다.",
        "이 시뮬레이션에서 옛 값도, 뒤로 간 읽기도 없습니다. read_repair 기본값 BLOCKING에서는 둘 이상 묻는 읽기가 옛 복제본에 새 값을 써 준 뒤 답합니다.",
      ],
      note: {
        kind: "cost",
        text: "기다리는 수만큼 지연이 늘어, 이 시뮬레이션에서 첫 쓰기 확인은 ONE이 300ms, QUORUM이 900ms입니다. 강한 읽기는 비용도 커서 DynamoDB는 최종 일관성 읽기에 절반의 읽기 단위를 매깁니다.",
      },
    },
    {
      title: "read_repair를 끄면",
      scene: SCENES.noRepair,
      body: [
        "쓰기가 진행 중일 때는 다른 문제가 남습니다. read_repair가 NONE이면 Cassandra는 단조 quorum 읽기를 보장하지 않아, quorum에 이르지 못한 쓰기가 한 읽기에 보였다가 다음 읽기에서 사라질 수 있습니다.",
        "이 장면은 복제 지연 1200ms, QUORUM/QUORUM, read_repair NONE입니다. 이 시뮬레이션에서 옛 값은 없지만 4번 뒤로 갑니다. 기본값인 BLOCKING은 복구 쓰기가 끝날 때까지 읽기를 기다리게 해 이를 막고, 테이블 옵션 read_repair는 Cassandra 4.0에 추가됐습니다.",
        "R + W > N은 겹침을 보장할 뿐 선형화 가능성은 아닙니다. 모든 읽기가 완료된 마지막 쓰기를 봐야 하면 선형화 가능성이 필요합니다.",
      ],
    },
  ],
  en: [
    {
      title: "When writes stop, replicas end up the same",
      scene: SCENES.short,
      body: [
        "The definition most people use is Werner Vogels': if no new updates are made to the object, eventually all accesses will return the last updated value. The period between the update and the moment when every observer is guaranteed to see it is the inconsistency window.",
        "In this scene the writer writes v1, then v2, to one key, and each write goes to all three replicas. r2 applies it one replication delay late and r3 two, and this scene sets the replication delay to 200 ms. Readers A and B read one replica every 0.3 s. In this simulation the three replicas agree on v2 at 2.3 s.",
      ],
      note: {
        kind: "limit",
        text: "Bailis and Ghodsi point out that this is purely a liveness property: something good eventually happens, and nothing is ruled out in the meantime.",
      },
    },
    {
      title: "Reads before convergence",
      scene: SCENES.one,
      body: [
        "Until replicas converge, a reader can get a stale value, a value older than one it already saw (a monotonic reads violation), or a result without its own write (a read your writes violation). If the read right after the write acknowledgement goes to a replica that has not received the write yet, the user does not see their own write.",
        "This scene uses a 600 ms replication delay and ONE for both writes and reads. In this simulation 9 of 26 reads are older than the newest acknowledged write. 2 are older than a value the same reader already saw, and the writer reads v0 from r3 100 ms after its acknowledgement, missing its own write. The scene's went back count covers these three.",
      ],
      note: {
        kind: "limit",
        text: "Cassandra's consistency level sets how many replicas must respond. ONE waits for one.",
      },
    },
    {
      title: "Raise only the write to QUORUM",
      scene: SCENES.quorumWrite,
      body: [
        "Cassandra always sends writes to all replicas regardless of consistency level; the level only sets how many responses the coordinator waits for. The consistency level changes what clients see, not how fast replication messages travel.",
        "In this simulation, raising the write to QUORUM while reading at ONE, the writer still reads v0 from r3 100 ms after its acknowledgement.",
      ],
      note: {
        kind: "limit",
        text: "A read that asks one replica has no guarantee of asking one that has the acknowledged write.",
      },
    },
    {
      title: "R + W > N",
      scene: SCENES.quorum,
      body: [
        "With a replication factor of 3, QUORUM is 2, and QUORUM for both reads and writes makes at least one replica take part in both. The Cassandra docs explain that the read then sees the acknowledged write.",
        "In this simulation no read is stale and none goes backwards. With read_repair at its default, BLOCKING, a read that asks two or more replicas writes the newest value to the stale ones before it answers.",
      ],
      note: {
        kind: "cost",
        text: "Waiting for more raises latency: in this simulation the first write is acknowledged after 300 ms at ONE and 900 ms at QUORUM. Strong reads also cost more; DynamoDB charges half a read unit for an eventually consistent read.",
      },
    },
    {
      title: "With read_repair off",
      scene: SCENES.noRepair,
      body: [
        "While a write is still in progress, another problem remains. With read_repair set to NONE, Cassandra does not provide monotonic quorum reads: a write that fails to reach a quorum may be visible in one read and then disappear in a subsequent read.",
        "This scene uses a 1200 ms delay, QUORUM/QUORUM and read_repair NONE. In this simulation no read is stale but 4 go backwards. BLOCKING, the default, makes the read wait for its repair writes and prevents this; the read_repair table option was added in Cassandra 4.0.",
        "R + W > N guarantees overlap, not linearizability. If every read must see the last completed write, you need linearizability.",
      ],
    },
  ],
};
