import {
  DEFAULT_PARAMS,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/noisy-neighbor/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/noisy-neighbor.tsv (guide.ts와 같은 주장만 씁니다)

/** tenant-a surges here in every scene, as in the thumbnail. */
export const TRIGGER_MS = THUMBNAIL_SCENARIO.trigger.atMs;

/** One fixed run: tenant-a surges at TRIGGER_MS, played up to `runMs` at `speed`. */
export interface NeighborRun {
  readonly params: SimulationParams;
  readonly runMs: number;
  /** Simulated ms per real ms. */
  readonly speed: number;
  /** The settings the scene names in its corner. */
  readonly setting: string;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: NeighborRun;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const run = (
  runMs: number,
  speed: number,
  setting: string,
  change: Partial<SimulationParams> = {},
): NeighborRun => ({ params: { ...DEFAULT_PARAMS, ...change }, runMs, speed, setting });

const SCENES = {
  creep: run(12_000, 1.5, "tenant-a 25/s", { noisyPerSecond: 25 }),
  surge: run(6_000, 1, "tenant-a 60/s"),
  limit: run(6_000, 1, "limit 10/s", { noisyLimitPerSecond: 10 }),
  fair: run(8_000, 1, "queues=6 handSize=1", { queues: 6, handSize: 1 }),
  shuffle: run(8_000, 1, "queues=6 handSize=2", { queues: 6, handSize: 2 }),
} as const satisfies Record<string, NeighborRun>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "시끄러운 이웃",
        gloss: "한 테넌트의 활동 때문에 자원을 함께 쓰는 다른 테넌트의 성능이 떨어지는 문제입니다.",
      },
      {
        term: "레이트 리밋",
        gloss: "테넌트마다 요청 상한을 두고 넘친 요청을 거절합니다.",
        slug: "rate-limiting",
      },
      {
        term: "공정 큐잉",
        gloss:
          "흐름마다 큐를 나누고 빈 자리를 큐에 돌아가며 줘서 한 흐름이 다른 흐름을 굶기지 못하게 합니다.",
      },
      {
        term: "셔플 샤딩",
        gloss:
          "테넌트마다 큐나 작업자 조합을 다르게 배정해 문제 테넌트와 모두 겹치는 이웃을 드물게 합니다.",
        slug: "shuffle-sharding",
      },
      {
        term: "handSize",
        gloss: "Kubernetes APF가 흐름마다 나눠 주는 큐 수입니다.",
      },
    ],
    chapters: [
      {
        keyword: "시끄러운 이웃",
        title: "한 테넌트가 용량을 조금 넘기기",
        scene: SCENES.creep,
        body: [
          "테넌트 8개가 동시에 4건을 처리하는 API 서버 하나를 함께 씁니다. 이 시뮬레이션에서 요청은 모두 100ms가 걸려 서버는 초당 40건을 처리하고, 테넌트마다 초당 3건을 보내 서버는 60%만 바쁩니다. 자리가 없으면 요청은 큐 하나(queues=1)에서 기다리고, 큐에 50건이 차 있으면 429를 받습니다.",
          "2초에 tenant-a가 초당 25건으로 늘립니다. 합이 처리량을 넘은 만큼 큐가 조금씩 차고, 뒤에 온 요청은 테넌트와 상관없이 앞선 요청을 모두 기다립니다. 이렇게 한 테넌트의 활동 때문에 다른 테넌트의 성능이 떨어지는 문제를 **시끄러운 이웃(noisy neighbor)**이라고 합니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 3.5초부터 다른 테넌트의 응답이 서비스 시간의 3배를 넘고, 12초까지 가장 느린 응답은 1.35초입니다. tenant-a가 더 많이 보내면 어떻게 될까요?",
        },
      },
      {
        keyword: "시끄러운 이웃",
        title: "이웃에게 번지는 429",
        scene: SCENES.surge,
        body: [
          "이 장면은 tenant-a가 초당 60건으로 늘리는 실행입니다. 공유 큐가 tenant-a의 요청으로 차서, 초당 3건만 보내는 다른 테넌트도 대부분 429를 받고 처리된 요청도 1초 넘게 기다립니다. 도착 간격이 일정한 모델이라 일부 테넌트는 모든 요청이 거절됩니다.",
          "밖에서 보면 같은 요청이 어떤 때는 성공하고 어떤 때는 무작위로 실패합니다. Azure 아키텍처 센터는 자원을 많이 쓰지 않는 테넌트에게 생기는 실패를 이 문제의 신호로 꼽습니다. 공유 큐만이 아닙니다. GitHub의 2026년 10월 장애에서는 마이그레이션 작업의 큰 쿼리가 공유 DB의 커넥션을 모두 써서 같은 DB를 쓰는 기능의 요청이 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 6초까지 다른 테넌트가 받은 429는 52건이고, 가장 느린 응답은 1.36초입니다. 그렇다면 tenant-a가 보낼 수 있는 양부터 묶으면 어떨까요?",
        },
      },
      {
        keyword: "레이트 리밋",
        title: "테넌트마다 요청 상한 두기",
        scene: SCENES.limit,
        body: [
          "**레이트 리밋(rate limiting)**은 테넌트마다 요청 상한을 두고, 한 테넌트가 공유 용량을 독차지하기 전에 넘친 요청을 거절합니다. Azure 아키텍처 센터는 쿼터와 스로틀링으로 한 테넌트가 시스템을 압도하지 못하게 하고, 그 한도를 고객에게 투명하게 알리라고 권합니다.",
          "이 장면은 큐 앞에서 tenant-a를 초당 10건으로 묶은 실행입니다. 넘는 요청은 큐에 들어가기 전에 429를 받고, 다른 테넌트는 계속 100ms에 응답을 받습니다.",
        ],
        note: {
          kind: "cost",
          text: "이 시뮬레이션에서 tenant-a는 6초까지 200건이 429를 받습니다. 서버는 초당 40건을 처리할 수 있는데 31건만 받아, 남는 자리가 있어도 한도를 넘는 요청은 거절됩니다. 남는 자리는 쓰게 두면서 이웃을 지킬 수는 없을까요?",
        },
      },
      {
        keyword: "공정 큐잉",
        title: "테넌트마다 큐를 나누고 돌아가며 꺼내기",
        scene: SCENES.fair,
        body: [
          "Kubernetes API Priority and Fairness는 흐름마다 큐를 나누고 **공정 큐잉(fair queuing)**으로 요청을 꺼내, 잘못 동작하는 컨트롤러가 다른 컨트롤러를 굶기지 못하게 합니다. 흐름 식별자를 해시해 큐를 고르고, 비는 자리는 요청이 있는 큐에 차례로 돌아갑니다. 이 시뮬레이션은 Kubernetes의 가상 완료 시각 대신 라운드 로빈을 씁니다.",
          "이 장면은 큐 6개에 테넌트마다 큐 1개(queues=6, handSize=1)를 준 실행입니다. 자원을 아예 나누는 [벌크헤드](bulkhead)와 달리 서버 자리 4개는 함께 쓰므로, tenant-a도 남는 자리를 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "테넌트가 큐보다 많으면 큐를 함께 씁니다. 이 시뮬레이션에서 tenant-a와 같은 큐에 걸린 tenant-g는 429를 14건 받고 2.11초를 기다리고, 다른 테넌트는 170ms 안에 응답을 받습니다. 테넌트마다 큐를 둘 이상 주면 어떨까요?",
        },
      },
      {
        keyword: "셔플 샤딩",
        title: "테넌트마다 큐 조합을 다르게 주기",
        scene: SCENES.shuffle,
        body: [
          "**셔플 샤딩(shuffle sharding)**은 테넌트마다 큐나 작업자의 조합을 다르게 배정합니다. AWS의 예에서 작업자 8개에서 2개씩 고르는 조합은 28가지라 한 고객의 문제가 미치는 범위는 1/28입니다. Route 53은 가상 네임서버 2,048개에서 도메인마다 4개를 배정합니다.",
          "Kubernetes APF에서는 **handSize**가 테넌트마다 나눠 주는 큐 수이고, 요청은 그중 가장 짧은 큐에 들어갑니다. 이 장면은 queues=6, handSize=2인 실행입니다. 손 패의 큐가 모두 tenant-a와 겹치는 테넌트가 없어, 다른 테넌트는 429 없이 230ms 안에 응답을 받습니다.",
        ],
        note: {
          kind: "cost",
          text: "tenant-a는 자기 큐에서 4.1초까지 기다리고 429를 145건 받습니다. handSize가 크면 두 흐름이 부딪힐 확률은 줄지만 소수의 흐름이 서버를 차지하기 쉬워집니다. 이 시뮬레이션에서 queues=8, handSize=4로 두면 다른 테넌트도 1.5초 넘게 기다립니다. AWS는 샤드마다 작업자가 2개뿐이면 여유 용량을 더 둬야 한다고 적습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Noisy neighbor",
        gloss:
          "One tenant's activity degrades the performance of the other tenants that share its resources.",
      },
      {
        term: "Rate limiting",
        gloss: "Caps each tenant's requests and rejects what goes over.",
        slug: "rate-limiting",
      },
      {
        term: "Fair queuing",
        gloss:
          "Gives each flow its own queue and hands free seats to the queues in turn, so one flow can't starve the others.",
      },
      {
        term: "Shuffle sharding",
        gloss:
          "Assigns each tenant a different combination of queues or workers, so few neighbors share all of a bad tenant's.",
        slug: "shuffle-sharding",
      },
      {
        term: "handSize",
        gloss: "How many queues Kubernetes APF deals to each flow.",
      },
    ],
    chapters: [
      {
        keyword: "Noisy neighbor",
        title: "One tenant goes a little over",
        scene: SCENES.creep,
        body: [
          "Eight tenants share one API server that runs 4 requests at once. In this simulation every request takes 100 ms, so the server handles 40 a second; each tenant sends 3 a second, so the server is only 60% busy. Without a free seat, requests wait in one queue (queues=1), and get 429 when it holds 50.",
          "At 2 s tenant-a goes up to 25 a second. The queue fills a little at a time by however much the total exceeds capacity, and a later request waits behind every earlier one whatever its tenant. One tenant's activity degrading the others' performance like this is the **noisy neighbor** problem.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation other tenants' replies take over three times the service time from 3.5 s on, and the slowest reply by 12 s is 1.35 s. What if tenant-a sends more?",
        },
      },
      {
        keyword: "Noisy neighbor",
        title: "429s spread to the neighbors",
        scene: SCENES.surge,
        body: [
          "This scene has tenant-a go up to 60 a second. The shared queue fills with tenant-a's requests, so tenants sending 3 a second get mostly 429s too, and the requests that get in wait over a second. With the model's evenly spaced arrivals, some tenants have every request rejected.",
          "From outside, the same request succeeds at one time and seems to fail at random at another. Azure Architecture Center names failures for a tenant that isn't using much of the system as a sign of this problem. It isn't only shared queues. In GitHub's October 2026 incident, a migration job's very large queries used all of a shared database's connections, and requests from features on the same database failed.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation the other tenants get 52 429s by 6 s, and the slowest reply is 1.36 s. So what if we first capped how much tenant-a can send?",
        },
      },
      {
        keyword: "Rate limiting",
        title: "Cap each tenant's requests",
        scene: SCENES.limit,
        body: [
          "**Rate limiting** caps each tenant's requests and rejects the excess before one tenant takes over the shared capacity. Azure Architecture Center recommends quotas through throttling so that one tenant can't overwhelm the system, and being transparent with clients about those limits.",
          "This scene caps tenant-a at 10 a second in front of the queue. Requests over the cap get 429 before they reach the queue, and the other tenants keep getting replies in 100 ms.",
        ],
        note: {
          kind: "cost",
          text: "In this simulation tenant-a gets 200 429s by 6 s. The server could handle 40 a second but receives 31, so requests over the cap are rejected even with seats to spare. Could the spare seats stay usable while the neighbors stay safe?",
        },
      },
      {
        keyword: "Fair queuing",
        title: "A queue per tenant, served in turn",
        scene: SCENES.fair,
        body: [
          "Kubernetes API Priority and Fairness gives flows their own queues and dispatches from them with **fair queuing**, so a poorly-behaved controller can't starve the others. It hashes the flow identifier to pick a queue, and a free seat goes to the queues with requests in turn. This simulation uses round robin instead of Kubernetes' virtual finish times.",
          "This scene gives six queues and one queue per tenant (queues=6, handSize=1). Unlike a [bulkhead](bulkhead), which divides the resources themselves, the server's four seats stay shared, so tenant-a uses spare seats too.",
        ],
        note: {
          kind: "limit",
          text: "With more tenants than queues, tenants share queues. In this simulation tenant-g, which lands in tenant-a's queue, gets 14 429s and waits 2.11 s, while the others get replies within 170 ms. What if each tenant got more than one queue?",
        },
      },
      {
        keyword: "Shuffle sharding",
        title: "A different set of queues per tenant",
        scene: SCENES.shuffle,
        body: [
          "**Shuffle sharding** assigns each tenant a different combination of queues or workers. In AWS's example there are 28 ways to pick 2 of 8 workers, so one customer's problem reaches 1/28th of the service. Route 53 assigns each domain 4 of 2,048 virtual name servers.",
          "In Kubernetes APF, **handSize** is how many queues each tenant is dealt, and a request joins the shortest of them. This scene runs with queues=6, handSize=2. No tenant has a hand entirely inside tenant-a's, so the other tenants get replies within 230 ms and no 429s.",
        ],
        note: {
          kind: "cost",
          text: "tenant-a waits up to 4.1 s in its own queues and gets 145 429s. A larger handSize makes two flows less likely to collide but makes it easier for a few flows to take over the server. In this simulation queues=8, handSize=4 makes other tenants wait over 1.5 s too. AWS notes that with only two workers per shard, more spare capacity must be kept.",
        },
      },
    ],
  },
};
