import {
  RetryStormSimulation,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/retry-storm/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/retry-storm.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run: the thumbnail's chain with these params, and its 2 s outage from 1.5 s. */
export interface StormScene {
  readonly params: SimulationParams;
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: StormScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const INCIDENT = THUMBNAIL_SCENARIO.incident;
const RUN_MS = 7000;

const scene = (change: Partial<SimulationParams>): StormScene => ({
  params: { ...THUMBNAIL_SCENARIO.params, ...change },
  runMs: RUN_MS,
});

const SCENES = {
  fits: scene({ usersPerSecond: 10 }),
  storm: scene({}),
  backoff: scene({ backoff: true }),
  oneLayer: scene({ retryAt: "last" }),
  budget: scene({ budget: true }),
} as const satisfies Record<string, StormScene>;

/**
 * Replays `scene` from the start up to `ms` in the model's 100 ms ticks, starting the outage at
 * the thumbnail's moment, as `replayThumbnail` does.
 */
export function replayScene({ params, runMs }: StormScene, ms: number): RetryStormSimulation {
  const until = Math.min(ms, runMs);
  const simulation = new RetryStormSimulation(params);
  simulation.advance(Math.min(until, INCIDENT.atMs));
  if (until < INCIDENT.atMs) return simulation;
  simulation.startIncident(INCIDENT.durationMs, INCIDENT.capacityFactor);
  simulation.advance(until - simulation.now);
  return simulation;
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "재시도 증폭",
        gloss: "층마다 재시도하면 아래층으로 갈수록 시도 횟수가 층마다 곱해집니다.",
      },
      {
        term: "준안정 장애",
        gloss: "계기가 사라져도 재시도 같은 유지 요인 때문에 나쁜 상태가 이어지는 장애입니다.",
        slug: "metastable-failure",
      },
      {
        term: "지수 백오프",
        gloss: "재시도할 때마다 기다리는 간격을 배수로 늘립니다.",
        slug: "exponential-backoff",
      },
      {
        term: "지터",
        gloss: "기다리는 간격에 임의 값을 섞어 재시도를 시간에 흩습니다.",
        slug: "jitter",
      },
      {
        term: "한 지점 재시도",
        gloss: "호출 경로의 여러 층 중 한 곳에서만 재시도하고 나머지 층은 실패를 그대로 올립니다.",
      },
      {
        term: "재시도 예산",
        gloss: "요청 하나가 아니라 전체 요청 중 재시도의 비율에 상한을 둡니다.",
        slug: "retry-budget",
      },
    ],
    chapters: [
      {
        keyword: "재시도 증폭",
        title: "장애 중에 불어나는 시도",
        scene: SCENES.fits,
        body: [
          "층마다 재시도하면 시도 횟수가 층마다 곱해집니다. 이것을 **재시도 증폭**이라 합니다. 층마다 __maxAttempts__번 시도하고 모두 실패하면 n층 아래 백엔드에는 요청당 maxAttempts의 n제곱만큼 시도가 갑니다. Google SRE 책의 예에서는 세 층이 3번씩 재시도(4번 시도)해 사용자 동작 하나가 DB에 64번 갑니다. AWS Builders' Library의 예에서는 5층 스택이 층마다 3번 시도해 DB 부하가 243배가 됩니다.",
          "이 장면은 두 층이 각자 3번 시도하고, 백엔드는 초당 100건을 처리합니다. 사용자는 초당 10건을 보내고, 1.5초부터 2초 동안 백엔드가 멈춥니다. 장애 중 백엔드로 가는 시도가 사용자 요청보다 늘어납니다. 불어난 부하까지 용량 안이라 장애가 끝나자 바로 회복합니다.",
        ],
        note: {
          kind: "limit",
          text: "사용자 요청이 많으면 불어난 부하가 용량을 넘습니다. 그렇다면 같은 구조에서 사용자 요청만 늘리면 장애가 끝난 뒤 어떻게 될까요?",
        },
      },
      {
        keyword: "준안정 장애",
        title: "장애가 끝나도 이어지는 과부하",
        scene: SCENES.storm,
        body: [
          "같은 구조에 사용자 요청만 초당 50건으로 늘립니다. 이 시뮬레이션에서 장애가 끝난 뒤에도 백엔드로 오는 시도가 처리량의 몇 배로 남고, 사용자 요청은 계속 실패합니다.",
          "Bronson 등(HotOS 2021)은 계기가 사라져도 나쁜 상태가 이어지는 장애를 **준안정 장애**라 부르고, 재시도를 가장 흔한 유지 요인 중 하나로 꼽습니다. 클라이언트가 타임아웃으로 포기한 요청을 서버가 계속 처리하면 쓸모 있는 처리량(__goodput__)이 0에 가까워집니다.",
        ],
        note: {
          kind: "limit",
          text: "빠져나오려면 부하를 크게 줄이거나 재시도 정책을 바꿔야 합니다. 먼저 재시도 간격을 늘리고 흩으면 어떨까요?",
        },
      },
      {
        keyword: "지수 백오프",
        title: "백오프와 지터 더하기",
        scene: SCENES.backoff,
        body: [
          "이 장면은 재시도 간격에 **지수 백오프**와 **지터**(full jitter)를 더합니다. 이 시뮬레이션에서도 장애 뒤 과부하가 이어집니다.",
          "Marc Brooker는 짧은 스파이크에는 백오프가 도움이 되지만, 많은 클라이언트가 각자 일을 보내는 긴 과부하에서는 서버로 가는 일이 줄지 않는다고 설명합니다. Slack은 2022년 2월 장애에서 클라이언트가 지수 백오프와 지터로 재시도했지만, 자동 재시도가 여전히 부하를 보탰다고 적었습니다.",
        ],
        note: {
          kind: "limit",
          text: "백오프와 지터는 재시도를 시간에 퍼뜨릴 뿐, 재시도 수를 줄이지 않습니다. 그렇다면 재시도하는 층을 줄여 곱해지는 횟수를 줄이면 어떨까요?",
        },
      },
      {
        keyword: "한 지점 재시도",
        title: "한 층에서만 재시도하기",
        scene: SCENES.oneLayer,
        body: [
          "Google SRE 책은 거절한 층의 바로 위 층에서만 재시도하고, 과부하 거절에는 재시도하지 말라는 오류를 돌려주라고 권합니다. AWS Builders' Library도 비용이 낮은 컨트롤 플레인과 데이터 플레인 작업은 스택의 한 지점에서만 재시도하라고 권합니다. 이 글에서는 이 방식을 **한 지점 재시도**라 부릅니다.",
          "이 장면은 백엔드 바로 위 층만 재시도합니다. 요청당 최대 시도가 9번에서 3번으로 줄지만, 이 시뮬레이션에서는 장애 뒤에도 백엔드로 오는 시도가 처리량을 넘어 과부하가 이어집니다.",
        ],
        note: {
          kind: "limit",
          text: "maxAttempts는 요청 하나의 시도 수만 제한합니다. 모든 요청이 실패하는 동안에는 재시도가 그 배수만큼 계속 나갑니다. 그렇다면 요청 하나가 아니라 전체 요청 중 재시도의 비율에 상한을 두면 어떨까요?",
        },
      },
      {
        keyword: "재시도 예산",
        title: "재시도 비율에 예산 두기",
        scene: SCENES.budget,
        body: [
          "**재시도 예산**은 재시도 비율에 상한을 둡니다. Google은 요청당 최대 3번 시도에 클라이언트별 재시도 비율 10% 미만을 더해 증폭을 3배 가까이에서 1.1배 정도로 줄였습니다.",
          "gRPC __retryThrottling__은 토큰으로 같은 일을 합니다. 실패한 시도마다 토큰 1개를 쓰고 성공한 호출마다 tokenRatio만큼 돌려받으며, 토큰이 maxTokens의 절반 이하면 재시도하지 않습니다. 토큰은 서버 이름별로 셉니다.",
          "이 장면은 두 층 모두 3번 시도하고 각 층에 retryThrottling(maxTokens 10, tokenRatio 0.1)을 둡니다. 이 시뮬레이션에서 장애 중 토큰이 바닥나 재시도가 멈추고, 백엔드는 장애가 끝난 뒤 1.5초 만에 회복합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Retry amplification",
        gloss: "When every layer retries, attempts multiply layer by layer on the way down.",
      },
      {
        term: "Metastable failure",
        gloss:
          "A failure whose bad state persists after the trigger is gone, held by a sustaining effect such as retries.",
        slug: "metastable-failure",
      },
      {
        term: "Exponential backoff",
        gloss: "Grows the wait before each retry by a multiplier.",
        slug: "exponential-backoff",
      },
      {
        term: "Jitter",
        gloss: "Mixes a random value into the wait so retries spread over time.",
        slug: "jitter",
      },
      {
        term: "Single-point retry",
        gloss:
          "Only one layer on the call path retries; the other layers pass the failure up as it is.",
      },
      {
        term: "Retry budget",
        gloss: "Caps the share of retries across all requests, not the attempts of one request.",
        slug: "retry-budget",
      },
    ],
    chapters: [
      {
        keyword: "Retry amplification",
        title: "Attempts multiply during an outage",
        scene: SCENES.fits,
        body: [
          "When every layer retries, attempts multiply layer by layer. This is **retry amplification**. If each layer makes __maxAttempts__ attempts and all fail, a backend n layers down gets maxAttempts to the power n attempts per request. In the Google SRE book's example, three layers each retry 3 times (4 attempts), so one user action reaches the database 64 times. In the AWS Builders' Library example, a 5-layer stack with 3 attempts per layer multiplies database load by 243.",
          "In this scene two layers each make 3 attempts, and the backend serves 100 per second. Users send 10 requests per second, and the backend stops for 2 s from 1.5 s. During the outage the backend gets more attempts than users send. The amplified load still fits capacity, so the system recovers as soon as the outage ends.",
        ],
        note: {
          kind: "limit",
          text: "With more user requests, the amplified load goes over capacity. So what happens after the outage if only the user requests grow?",
        },
      },
      {
        keyword: "Metastable failure",
        title: "Overload outlasts the outage",
        scene: SCENES.storm,
        body: [
          "Same structure, with users raised to 50 requests per second. In this simulation the backend still gets several times its capacity after the outage ends, and user requests keep failing.",
          "Bronson et al. (HotOS 2021) call a failure that persists after its trigger is gone a **metastable failure**, and name retries as one of the most common sustaining effects. When the server keeps working on requests clients already gave up on, useful throughput (__goodput__) approaches 0.",
        ],
        note: {
          kind: "limit",
          text: "Getting out takes a strong push: cutting load sharply or changing the retry policy. First, what if the retries wait longer and spread out?",
        },
      },
      {
        keyword: "Exponential backoff",
        title: "Add backoff and jitter",
        scene: SCENES.backoff,
        body: [
          "This scene adds **exponential backoff** with full **jitter** to the retries. In this simulation the overload still continues after the outage.",
          "Marc Brooker explains that backoff helps with short spikes, but under long overload, with many clients each sending work, it doesn't reduce the work reaching the server. Slack wrote that in its February 2022 incident its clients retried with exponential backoff and jitter, yet automatic retries still added load.",
        ],
        note: {
          kind: "limit",
          text: "Backoff and jitter only spread retries over time. They don't reduce how many there are. So what if fewer layers retry, so the attempts multiply fewer times?",
        },
      },
      {
        keyword: "Single-point retry",
        title: "Retry at one layer only",
        scene: SCENES.oneLayer,
        body: [
          "The Google SRE book advises retrying only at the layer right above the one that rejected, and returning an error that says not to retry when rejecting for overload. The AWS Builders' Library also recommends retrying cheap control plane and data plane operations at a single point in the stack. This page calls that **single-point retry**.",
          "In this scene only the layer above the backend retries. The most attempts per request drop from 9 to 3, but in this simulation the backend still gets more attempts than its capacity after the outage, and the overload continues.",
        ],
        note: {
          kind: "limit",
          text: "maxAttempts limits only the attempts of one request. While every request fails, retries keep going out at that multiple. So what if the cap were on the share of retries across all requests instead?",
        },
      },
      {
        keyword: "Retry budget",
        title: "Put a budget on the retry ratio",
        scene: SCENES.budget,
        body: [
          "A **retry budget** caps the share of retries. Google added a per-client retry ratio under 10% to a limit of 3 attempts per request, cutting amplification from nearly 3x to about 1.1x.",
          "gRPC __retryThrottling__ does the same with tokens. Each failed attempt takes 1 token and each successful call returns tokenRatio; at or below half of maxTokens, it stops retrying. Tokens are counted per server name.",
          "In this scene both layers make 3 attempts, and each has retryThrottling (maxTokens 10, tokenRatio 0.1). In this simulation the tokens run out during the outage and retries stop, and the backend recovers 1.5 s after the outage ends.",
        ],
      },
    ],
  },
};
