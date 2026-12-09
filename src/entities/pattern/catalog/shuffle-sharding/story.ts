import {
  DEFAULT_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/shuffle-sharding/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/shuffle-sharding.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run: the poison customer starts at 1 s; the run plays up to `runMs`. */
export interface ShuffleScene {
  readonly params: SimulationParams;
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: ShuffleScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const scene = (change: Partial<SimulationParams>, runMs = 4_500): ShuffleScene => ({
  params: { ...DEFAULT_PARAMS, ...change },
  runMs,
});

export const SCENES = {
  shared: scene({ sharding: "none" }, 6_500),
  fixed: scene({ sharding: "fixed" }),
  shuffleNoRetry: scene({ isClientRetryEnabled: false }),
  shuffle: scene({}),
  replaced: scene({ replaceAfterMs: 300 }, 6_500),
} as const satisfies Record<string, ShuffleScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "피해 범위",
        gloss:
          "한 문제가 영향을 주는 고객이나 자원의 범위입니다. 영어로는 blast radius라고 합니다.",
      },
      {
        term: "독 요청",
        gloss: "처리하는 작업자를 멈추게 하는 요청입니다. 다시 보내면 받은 작업자도 멈춥니다.",
      },
      {
        term: "샤딩",
        gloss: "작업자를 고정된 묶음(샤드)으로 나누고, 고객마다 한 묶음만 쓰게 합니다.",
        slug: "sharding",
      },
      {
        term: "셔플 샤드",
        gloss:
          "카드 패를 나눠 주듯 고객마다 따로 고른 작업자 조합입니다. 패끼리 작업자 일부를 공유할 수 있습니다.",
      },
      {
        term: "장애 허용 클라이언트",
        gloss: "패의 작업자가 실패하면 같은 패의 다른 작업자로 다시 보내는 클라이언트입니다.",
      },
      {
        term: "죽음의 쿼리",
        gloss: "Grafana Mimir 문서가 querier를 멈추게 하는 테넌트의 쿼리를 부르는 이름입니다.",
      },
    ],
    chapters: [
      {
        keyword: "피해 범위",
        title: "모든 작업자를 함께 쓰기",
        scene: SCENES.shared,
        body: [
          "작업자 8개가 고객 28명의 요청을 함께 처리합니다. 작업자 하나가 멈춰도 나머지 일곱이 일을 넘겨받으므로 여유 용량이 조금만 듭니다. 아래 칸이 고객이고, 칸 안의 눈금 8개 중 채워진 것이 그 고객이 쓰는 작업자입니다.",
          "1초부터 한 고객이 **독 요청(poison request)**을 보냅니다. 이 요청을 받은 작업자는 멈추고, 고객은 같은 요청을 다음 작업자에게 다시 보냅니다. 큐에서 처리할 때마다 실패하는 메시지는 [독 메시지](poison-message)라고 부릅니다. 바쁜 고객 하나가 모두를 밀어내는 [시끄러운 이웃](noisy-neighbor)은 고객마다 요청 상한을 두는 [레이트 리밋](rate-limiting)으로 줄일 수 있지만, 독 요청은 상한 안의 요청 하나로도 작업자를 멈춥니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 5.5초에 작업자 8개가 모두 멈추고 고객 28명 모두 응답을 받지 못합니다. AWS는 호출자가 같은 요청을 작업자마다 되풀이해 모든 작업자를 쓰러뜨리는 [연쇄 장애](cascading-failure)를 설명하며, 이때의 **피해 범위(blast radius)**를 '모든 것과 모든 사람'이라고 부릅니다. 그렇다면 작업자를 묶음으로 나눠 고객마다 한 묶음만 쓰게 하면 어떨까요?",
        },
      },
      {
        keyword: "샤딩",
        title: "작업자를 고정된 샤드로 나누기",
        scene: SCENES.fixed,
        body: [
          "**샤딩(sharding)**은 작업자 8개를 2개씩 샤드 4개로 나누고, 고객을 샤드에 나눠 배정합니다. 이 장면에서는 한 줄의 고객 7명이 한 샤드를 씁니다. 샤드 안에 작업자가 둘이라 한쪽이 멈춰도 다른 쪽이 받습니다.",
          "이 시뮬레이션에서 독 요청은 자기 샤드의 작업자 2개만 멈춥니다. 같은 샤드의 고객 7명은 함께 멈추고, 나머지 21명은 영향을 받지 않습니다. AWS는 샤드가 4개면 피해 범위가 전체의 4분의 1로 줄어든다고 설명하고, 이것을 [벌크헤드](bulkhead)와 같은 효과라고 부릅니다.",
        ],
        note: {
          kind: "limit",
          text: "피해 범위는 샤드 수에 비례해서만 줄어듭니다. 샤드가 100개여도 고객 1%는 영향을 받습니다. 샤드마다 작업자가 둘뿐이라 장애를 받아낼 여유 용량도 더 둬야 합니다. 그렇다면 샤드를 고정하지 않고 고객마다 작업자 조합을 따로 고르면 어떨까요?",
        },
      },
      {
        keyword: "셔플 샤드",
        title: "고객마다 작업자 조합을 따로 고르기",
        scene: SCENES.shuffleNoRetry,
        body: [
          "셔플 샤딩은 카드 패를 나눠 주듯 고객마다 작업자 2개를 골라 **셔플 샤드(shuffle shard)**를 만듭니다. 작업자 8개에서 2개를 고르는 조합은 28가지입니다. 무작위로 나눠 주면 두 고객이 같은 패를 받을 수도 있지만, 이 장면은 28가지를 고객 28명에게 하나씩 줍니다. 패끼리는 작업자 하나를 공유할 수 있습니다.",
          "이 시뮬레이션에서 독 요청이 w3과 w6을 멈춥니다. 고객마다 패가 다르므로 이 두 작업자를 모두 쓰는 고객은 독 요청을 보낸 고객뿐입니다. 15명은 둘 중 어느 것도 쓰지 않고, 12명은 하나만 함께 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "이 장면의 클라이언트는 실패한 요청을 다시 보내지 않습니다. 이 시뮬레이션에서 작업자 하나를 공유한 12명은 요청의 절반이 실패합니다. 그렇다면 실패한 요청을 패의 다른 작업자로 다시 보내면 어떨까요?",
        },
      },
      {
        keyword: "장애 허용 클라이언트",
        title: "패의 다른 작업자로 다시 보내기",
        scene: SCENES.shuffle,
        body: [
          "Colm MacCárthaigh는 클라이언트가 셔플 샤드의 엔드포인트를 하나가 성공할 때까지 모두 시도하게 하라고 합니다. 이런 **장애 허용 클라이언트(fault-tolerant client)**가 있으면 작업자 하나를 공유한 고객은 다른 작업자에게서 응답을 받습니다.",
          "고객마다 패가 다른 이 시뮬레이션에서 12명은 [재시도](retry) 뒤 응답을 받고, 응답을 받지 못하는 고객은 독 요청을 보낸 1명뿐입니다. AWS는 고객마다 셔플 샤드를 주면 피해 범위가 1/28로, 고정 샤딩보다 7배 좁아진다고 설명합니다.",
          "작업자가 많을수록 조합은 빠르게 늘어납니다. Amazon Route 53은 가상 네임서버 2,048개에서 도메인마다 4개를 주며, 가능한 조합은 약 7,300억 가지입니다. 어떤 두 도메인도 가상 네임서버를 2개보다 많이 공유하지 않게 배정합니다.",
        ],
        note: {
          kind: "cost",
          text: "클라이언트 재시도가 이런 부분 장애를 제대로 다뤄야 격리됩니다. AWS 글은 재시도를 신중히 구현하고 시험해야 영향이 거의 없다고 적습니다. Grafana Mimir 문서는 셔플 샤딩에 자원이 더 들지 않지만 인스턴스 사이의 부하가 고르지 않을 수 있다고 적습니다. 그런데 멈춘 작업자를 다른 작업자로 곧바로 바꿔 주면 어떻게 될까요?",
        },
      },
      {
        keyword: "죽음의 쿼리",
        title: "멈춘 작업자를 곧바로 바꿀 때 번지는 장애",
        scene: SCENES.replaced,
        body: [
          "Grafana Mimir에서 테넌트의 **죽음의 쿼리(query of death)**가 querier를 멈추면, 다른 querier가 곧바로 그 테넌트의 샤드에 들어옵니다. 테넌트가 같은 쿼리를 되풀이하면 새 querier도 멈추고, 실행 중인 querier가 하나씩 모두 멈출 수 있습니다. 문서는 이것이 셔플 샤딩이 피해 범위를 가둔다는 가정을 깬다고 적습니다.",
          "이 장면은 멈춘 작업자를 0.3초 뒤 모든 패에서 살아 있는 다른 작업자로 바꿉니다. 이 시뮬레이션에서 독 요청은 새로 들어온 작업자를 차례로 멈추고, 5.5초에 작업자 8개가 모두 멈춥니다.",
        ],
        note: {
          kind: "cost",
          text: "Mimir는 query-scheduler의 실험적 설정 __querier-forget-delay__로 멈춘 querier를 정한 시간 동안 테넌트의 샤드에 남겨 둡니다. 문서는 1분이 적당한 절충일 수 있다고 합니다. 그동안 그 테넌트는 줄어든 querier로 돌고, 남은 querier가 하나도 없을 수도 있습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Blast radius",
        gloss:
          "How many customers or resources one problem affects. AWS calls it the scope of impact.",
      },
      {
        term: "Poison request",
        gloss:
          "A request that stops the worker that handles it. Sent again, it stops the next one too.",
      },
      {
        term: "Sharding",
        gloss: "Splits the workers into fixed groups (shards) and gives each customer one group.",
        slug: "sharding",
      },
      {
        term: "Shuffle shard",
        gloss:
          "A combination of workers picked for each customer, like a hand dealt from a deck of cards. Hands may share some workers.",
      },
      {
        term: "Fault-tolerant client",
        gloss: "A client that sends a failed request on to another worker in the same hand.",
      },
      {
        term: "Query of death",
        gloss: "The Grafana Mimir docs' name for a tenant's query that crashes a querier.",
      },
    ],
    chapters: [
      {
        keyword: "Blast radius",
        title: "One fleet for everyone",
        scene: SCENES.shared,
        body: [
          "Eight workers handle the requests of 28 customers together. When one worker stops, the other seven absorb its work, so little slack capacity is needed. The cells below are customers, and the filled marks among the eight in a cell are the workers that customer uses.",
          "From 1 s one customer sends a **poison request**. The worker that receives it stops, and the customer sends the same request on to the next worker. A message that fails every time a queue consumer handles it is called a [poison message](poison-message). [Rate limiting](rate-limiting) per customer helps against a [noisy neighbor](noisy-neighbor), one busy customer swamping everyone else, but a single poison request within the limit still stops a worker.",
        ],
        note: {
          kind: "limit",
          text: 'In this simulation all eight workers are down at 5.5 s, and none of the 28 customers gets an answer. AWS describes this [cascading failure](cascading-failure), where a caller retries the same request against worker after worker until all have fallen over, and calls its **blast radius** "everything and everyone". So what if the workers were split into groups and each customer used only one?',
        },
      },
      {
        keyword: "Sharding",
        title: "Fixed shards of workers",
        scene: SCENES.fixed,
        body: [
          "**Sharding** splits the eight workers into four shards of two and spreads the customers over the shards. In this scene the seven customers on one row share one shard. With two workers in a shard, one can take over when the other stops.",
          "In this simulation the poison request stops only the two workers of its own shard. The seven customers of that shard go down together, and the other 21 are not affected. AWS explains that with four shards the blast radius shrinks to a quarter of the service, and calls this the same kind of [bulkhead](bulkhead) effect.",
        ],
        note: {
          kind: "limit",
          text: "The blast radius shrinks only in proportion to the number of shards. Even with 100 shards, 1% of customers are affected. With only two workers per shard, more slack capacity is needed to absorb failures too. So what if shards weren't fixed, and each customer got its own combination of workers?",
        },
      },
      {
        keyword: "Shuffle shard",
        title: "A combination of workers per customer",
        scene: SCENES.shuffleNoRetry,
        body: [
          "Shuffle sharding picks two workers for each customer, like dealing a hand of cards, to make a **shuffle shard**. Eight workers give 28 combinations of two. Hands dealt at random could give two customers the same hand, but this scene gives one of the 28 to each of the 28 customers. Two hands may share one worker.",
          "In this simulation the poison request stops w3 and w6. Since every customer has a different hand, the only customer that uses both is the one sending the poison request. Fifteen customers use neither, and twelve share one of them.",
        ],
        note: {
          kind: "limit",
          text: "The clients in this scene don't send a failed request again. In this simulation the twelve customers that share one worker lose half of their requests. So what if a failed request went on to the other worker in the hand?",
        },
      },
      {
        keyword: "Fault-tolerant client",
        title: "Retry on the other worker in the hand",
        scene: SCENES.shuffle,
        body: [
          "Colm MacCárthaigh says to have the client try every endpoint in the shuffle shard until one succeeds. With such a **fault-tolerant client**, a customer that shares one worker gets its answer from the other.",
          "In this simulation, where every customer has a different hand, the twelve customers get answers after a [retry](retry), and the only customer left without one is the one sending the poison request. AWS explains that giving each customer a shuffle shard narrows the blast radius to 1/28, seven times better than fixed sharding.",
          "Combinations grow fast as workers are added. Amazon Route 53 gives each domain four of 2,048 virtual name servers, which makes about 730 billion possible shuffle shards. It assigns them so that no two domains share more than two virtual name servers.",
        ],
        note: {
          kind: "cost",
          text: "The isolation holds only if client retries handle this partial failure correctly. The AWS post says the impact is negligible only if the retries have been carefully implemented and tested. The Grafana Mimir docs say shuffle sharding doesn't require more resources, but can leave instances unevenly loaded. But what happens when a stopped worker is replaced at once?",
        },
      },
      {
        keyword: "Query of death",
        title: "Failure that spreads when stopped workers are replaced at once",
        scene: SCENES.replaced,
        body: [
          "In Grafana Mimir, when a tenant's **query of death** crashes a querier, another querier is immediately assigned to the tenant's shard. If the tenant repeats the query, the new querier crashes as well, and all running queriers can crash one by one. The docs say this invalidates the assumption that shuffle sharding contains the blast radius.",
          "This scene replaces a stopped worker in every hand with another live worker 0.3 s later. In this simulation the poison request stops each newcomer in turn, and all eight workers are down at 5.5 s.",
        ],
        note: {
          kind: "cost",
          text: "The experimental __querier-forget-delay__ of Mimir's query-scheduler keeps a crashed querier in the tenant's shard for a set time. The docs say 1 minute might be a reasonable trade-off. Meanwhile the tenant runs with fewer queriers, and it could end up with none.",
        },
      },
    ],
  },
};
