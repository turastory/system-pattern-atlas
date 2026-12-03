import {
  BURST_SCHEDULE,
  PLAN,
  TokenBucketRun,
  type Schedule,
  type SimulationParams,
} from "@/entities/pattern/catalog/token-bucket/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/token-bucket.tsv

/** What a scene row is called on the stage (copy.ts names each). */
export type RowLabel = "plan" | "small" | "large" | "timer" | "continuous" | "reject" | "wait";

export interface SceneRow {
  readonly label: RowLabel;
  readonly params: SimulationParams;
}

/** What the ending reports. */
export type Outcome =
  /** Each row's share of the requests sent in [fromMs, toMs). */
  | { readonly kind: "tally"; readonly fromMs: number; readonly toMs: number }
  /** How many went ahead in [fromMs, toMs) and over how long. */
  | { readonly kind: "spread"; readonly fromMs: number; readonly toMs: number }
  /** The burst's share per row, and the longest wait. */
  | { readonly kind: "wait"; readonly fromMs: number; readonly toMs: number };

/** One fixed run: every row gets the same schedule. */
export interface BucketScene {
  readonly schedule: Schedule;
  readonly rows: readonly SceneRow[];
  readonly runMs: number;
  readonly outcome: Outcome;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: BucketScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const row = (
  label: RowLabel,
  schedule: Schedule,
  bucket: SimulationParams["bucket"],
  wait?: number,
): SceneRow => ({
  label,
  params:
    wait === undefined
      ? { bucket, onEmpty: "reject", schedule }
      : { bucket, onEmpty: "wait", maxWaitMs: wait, schedule },
});

/** Four requests at once, every second: 4 per second on average. */
const CLUMPS: Schedule = {
  segments: [],
  bursts: [500, 1500, 2500, 3500].map((atMs) => ({ atMs, count: 4, gapMs: 10 })),
};
/** A steady 10 per second. */
const STEADY: Schedule = { segments: [{ fromMs: 0, toMs: 4500, rps: 10 }], bursts: [] };
/** 2 per second around a burst of 15 at 1 s. */
const BURST_ONLY: Schedule = {
  segments: [
    { fromMs: 0, toMs: 1000, rps: 2 },
    { fromMs: 2200, toMs: 4000, rps: 2 },
  ],
  bursts: [{ atMs: 1000, count: 15, gapMs: 10 }],
};
const SMALL = { rateLimit: 5, burstLimit: 5 } as const;

export const SCENES = {
  bucket: {
    schedule: BURST_SCHEDULE,
    rows: [row("plan", BURST_SCHEDULE, PLAN)],
    runMs: 4500,
    outcome: { kind: "tally", fromMs: 1600, toMs: 1800 },
  },
  size: {
    schedule: CLUMPS,
    rows: [row("small", CLUMPS, { rateLimit: 5, burstLimit: 1 }), row("large", CLUMPS, PLAN)],
    runMs: 4000,
    outcome: { kind: "tally", fromMs: 0, toMs: 4000 },
  },
  refill: {
    schedule: STEADY,
    rows: [
      row("timer", STEADY, { ...SMALL, fillIntervalMs: 1000 }),
      row("continuous", STEADY, SMALL),
    ],
    runMs: 4000,
    outcome: { kind: "spread", fromMs: 3000, toMs: 4000 },
  },
  wait: {
    schedule: BURST_ONLY,
    rows: [row("reject", BURST_ONLY, SMALL), row("wait", BURST_ONLY, SMALL, 1000)],
    runMs: 3000,
    outcome: { kind: "wait", fromMs: 1000, toMs: 1200 },
  },
} as const satisfies Record<string, BucketScene>;

/** The scene's rows as runs; every decision is made up front. */
export function sceneRuns(scene: BucketScene): TokenBucketRun[] {
  return scene.rows.map((r) => new TokenBucketRun(r.params));
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "토큰 버킷",
        gloss:
          "일정 속도로 토큰이 차는 버킷에서 요청마다 토큰 하나를 꺼내 쓰는 방식입니다. 토큰이 없으면 요청을 거절하거나 기다리게 합니다.",
      },
      {
        term: "버킷 크기",
        gloss:
          "버킷이 담을 수 있는 토큰 수이자, 쉬던 클라이언트가 한 번에 보낼 수 있는 요청 수입니다.",
      },
      {
        term: "연속 충전",
        gloss: "타이머 없이, 버킷을 읽을 때 지난 시간만큼 토큰을 더하는 방식입니다.",
      },
      {
        term: "대기",
        gloss: "토큰이 없는 요청을 거절하지 않고 다음 토큰이 찰 때까지 미뤘다 보내는 방식입니다.",
      },
      {
        term: "리키 버킷",
        gloss:
          "요청을 큐에 담아 일정 속도로 내보내거나, 같은 속도로 줄어드는 카운터로 요청을 판정하는 방식입니다.",
        slug: "leaky-bucket",
      },
    ],
    chapters: [
      {
        keyword: "토큰 버킷",
        title: "토큰을 꺼내 쓰기",
        scene: SCENES.bucket,
        body: [
          "**토큰 버킷**은 요청마다 토큰 하나를 꺼내 쓰는 방식으로 [레이트 리밋](rate-limiting)을 셉니다. 버킷은 가득 찬 채 시작하고, 초당 정해진 개수만큼 다시 찹니다. 토큰이 없으면 요청을 거절합니다.",
          "AWS API Gateway는 이 두 값을 __rateLimit__(초당 더하는 토큰 수)과 __burstLimit__(버킷 용량)으로 받습니다. 이를 넘는 클라이언트는 429를 받을 수 있습니다. Go의 golang.org/x/time/rate도 크기 b, 초당 r개의 토큰 버킷입니다.",
          "이 시뮬레이션은 rateLimit 5, burstLimit 10입니다. 초당 2건을 보내던 클라이언트가 1.6초에 15건을 몰아 보내고, 2초부터 초당 8건을 보냅니다.",
        ],
        note: {
          kind: "cost",
          text: "이 시뮬레이션에서 몰림 15건 중 10건은 모아 둔 토큰으로 통과하고 5건은 429를 받습니다. 그 뒤에는 초당 5건만 통과합니다. 길이 T인 어느 구간에서든 최대 burstLimit + rateLimit x T건이 지나갑니다. 그렇다면 버킷 크기는 얼마로 잡아야 할까요?",
        },
      },
      {
        keyword: "버킷 크기",
        title: "버킷 크기로 몰림 허용 정하기",
        scene: SCENES.size,
        body: [
          "**버킷 크기**는 쉬던 클라이언트가 한 번에 보낼 수 있는 요청 수입니다. 속도가 같아도 버킷 크기에 따라 같은 트래픽의 결과가 달라집니다. API Gateway 문서는 burst 한도를 429를 돌려주기 전에 받아 줄 동시 요청 수의 목표로 설명합니다.",
          "이 시뮬레이션은 rateLimit 5인 버킷 두 개에 같은 요청을 보냅니다. 클라이언트는 1초마다 4건을 한꺼번에 보내, 평균은 초당 4건입니다. burstLimit 1은 16건 중 4건을, burstLimit 10은 16건을 모두 통과시킵니다.",
        ],
        note: {
          kind: "limit",
          text: "평균이 한도보다 낮아도 버킷이 작으면 몰려 온 요청을 거절합니다. 버킷을 키우면 그만큼이 한꺼번에 뒤로 넘어갑니다. 토큰을 채우는 시점도 몰림의 모양을 바꿉니다. 정해진 간격마다 한꺼번에 채우면 어떻게 될까요?",
        },
      },
      {
        keyword: "연속 충전",
        title: "읽을 때마다 지난 시간만큼 채우기",
        scene: SCENES.refill,
        body: [
          "Envoy의 __token_bucket__ 설정은 fill_interval마다 tokens_per_fill개를 더한다고 정의합니다. Envoy local_ratelimit은 v1.31.0에서 타이머 기반 버킷을 버리고, 버킷에 접근할 때 토큰을 채우도록 바꿨습니다.",
          "**연속 충전**은 마지막으로 읽은 시각과 그때의 토큰 수만 두고, 요청이 오면 지난 시간만큼 토큰을 더합니다. 타이머가 없어도 됩니다.",
          "이 시뮬레이션은 rateLimit 5, 버킷 5에 초당 10건을 보냅니다. fill_interval 1s로 채우는 버킷은 매초 처음 0.4초 안에 5건을 통과시키고 나머지를 거절합니다. 연속 충전 버킷은 같은 1초에 5건을 200ms 간격으로 통과시킵니다.",
        ],
        note: {
          kind: "cost",
          text: "연속 충전은 키마다 토큰 수와 시각 두 값을 두고 요청마다 계산합니다. Stripe처럼 여러 서버가 버킷을 함께 쓰면 이 값을 Redis 같은 공유 저장소에 둡니다. 지금까지는 토큰이 없으면 거절했습니다. 거절하지 않고 다음 토큰까지 기다리게 하면 어떨까요?",
        },
      },
      {
        keyword: "대기",
        title: "토큰이 없으면 기다리기",
        scene: SCENES.wait,
        body: [
          "**대기**는 토큰이 없는 요청을 거절하지 않고, 다음 토큰이 찰 때까지 미뤘다 보냅니다. golang.org/x/time/rate의 Wait는 토큰을 얻을 때까지 막고, 예상 대기가 context 마감을 넘으면 오류를 돌려줍니다. Linux tc의 __TBF__는 토큰이 없으면 패킷을 큐에 두고, limit나 latency로 큐의 크기를 정합니다.",
          "이 시뮬레이션은 rateLimit 5, 버킷 5에 15건을 몰아 보냅니다. 거절하는 버킷은 5건만 통과시킵니다. 최대 1초까지 기다리게 하는 버킷은 10건을 통과시키고, 토큰이 없던 5건을 200ms 간격으로 내보냅니다. 가장 오래 기다린 요청은 0.91초를 기다립니다.",
        ],
        note: {
          kind: "cost",
          text: "기다리는 요청은 그동안 연결과 메모리를 잡고, 응답도 그만큼 늦어집니다. 기다릴 수 있는 시간에 상한을 두지 않으면 몰림이 대기열로 쌓입니다. 요청을 큐에 담아 일정한 속도로만 내보내는 방식은 **리키 버킷**이라고도 부릅니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Token bucket",
        gloss:
          "A bucket that refills with tokens at a steady rate, where each request takes one token. With no token left, a request is rejected or made to wait.",
      },
      {
        term: "Bucket size",
        gloss:
          "How many tokens the bucket holds, and so how many requests an idle client can send at once.",
      },
      {
        term: "Continuous refill",
        gloss:
          "Adding tokens for the time that has passed whenever the bucket is read, with no timer.",
      },
      {
        term: "Waiting",
        gloss:
          "Holding a request that finds no token until the next token comes in, instead of rejecting it.",
      },
      {
        term: "Leaky bucket",
        gloss:
          "Queuing requests and letting them out at a steady rate, or judging them with a counter that drains at that rate.",
        slug: "leaky-bucket",
      },
    ],
    chapters: [
      {
        keyword: "Token bucket",
        title: "Take a token per request",
        scene: SCENES.bucket,
        body: [
          "A **token bucket** counts for [rate limiting](rate-limiting) by taking one token per request. The bucket starts full and refills by a set number of tokens per second. With no token left, the request is rejected.",
          "AWS API Gateway takes the two values as __rateLimit__ (tokens added per second) and __burstLimit__ (the bucket's capacity). Clients over them may receive 429. Go's golang.org/x/time/rate is also a token bucket of size b refilled at r tokens per second.",
          "This simulation uses rateLimit 5 and burstLimit 10. A client that sends 2 requests per second sends 15 at once at 1.6 s, then 8 per second from 2 s.",
        ],
        note: {
          kind: "cost",
          text: "In this simulation 10 of the 15 requests in the burst pass on saved tokens and 5 get 429. After that only 5 per second pass. Over any span T, at most burstLimit + rateLimit x T requests get through. So how big should the bucket be?",
        },
      },
      {
        keyword: "Bucket size",
        title: "Set the burst you allow with the bucket size",
        scene: SCENES.size,
        body: [
          "The **bucket size** is how many requests an idle client can send at once. At the same rate, the same traffic ends differently with a different bucket size. The API Gateway docs describe the burst limit as the target maximum number of concurrent request submissions it will fulfill before returning 429.",
          "This simulation sends the same requests to two buckets with rateLimit 5. The client sends 4 requests at once every second, 4 per second on average. burstLimit 1 lets 4 of the 16 through, and burstLimit 10 lets all 16 through.",
        ],
        note: {
          kind: "limit",
          text: "Even when the average stays under the limit, a small bucket rejects requests that come together. A bigger bucket passes that many at once to whatever sits behind it. When tokens come in also shapes the bursts. What happens if they are added all at once at fixed intervals?",
        },
      },
      {
        keyword: "Continuous refill",
        title: "Add the elapsed time's tokens on every read",
        scene: SCENES.refill,
        body: [
          "Envoy's __token_bucket__ setting is defined as adding tokens_per_fill tokens during each fill_interval. In v1.31.0, Envoy local_ratelimit moved to a non-timer token bucket that refills tokens when the bucket is accessed.",
          "**Continuous refill** keeps only the time of the last read and the tokens at that time, and adds tokens for the elapsed time when a request comes. No timer is needed.",
          "This simulation sends 10 requests per second to a bucket of 5 with rateLimit 5. The bucket filled every fill_interval of 1 s lets 5 through in the first 0.4 s of each second and rejects the rest. The continuously refilled bucket lets 5 through in the same second, 200 ms apart.",
        ],
        note: {
          kind: "cost",
          text: "Continuous refill keeps two values per key, tokens and a time, and computes on every request. When several servers share a bucket, as at Stripe, those values live in a shared store such as Redis. So far a request with no token was rejected. What if it waited for the next token instead?",
        },
      },
      {
        keyword: "Waiting",
        title: "Wait when there is no token",
        scene: SCENES.wait,
        body: [
          "**Waiting** holds a request that finds no token until the next token comes in, then lets it go. In golang.org/x/time/rate, Wait blocks until a token can be obtained, and returns an error if the expected wait exceeds the context's deadline. Linux tc's __TBF__ queues packets when no tokens are left, and limit or latency sets how much can wait.",
          "This simulation sends a burst of 15 to a bucket of 5 with rateLimit 5. The rejecting bucket lets 5 through. The bucket that lets requests wait up to 1 s lets 10 through, sending the 5 that found no token 200 ms apart. The longest wait is 0.91 s.",
        ],
        note: {
          kind: "cost",
          text: "A waiting request holds its connection and memory, and its response comes that much later. Without a cap on the wait, a burst piles up as a queue. Queuing requests and letting them out only at a steady rate is also called a **leaky bucket**.",
        },
      },
    ],
  },
};
