import {
  DEFAULT_PARAMS,
  replay,
  type BudgetKind,
  type RetryBudgetSimulation,
  type SimulationParams,
} from "@/entities/pattern/catalog/retry-budget/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/retry-budget.tsv (guide.ts와 같은 주장만 씁니다)

/**
 * One fixed run: every attempt fails at `failure.rate` from `failure.fromMs` until `failure.toMs`.
 * The scene shows simulated time from `shownFromMs` to `shownToMs`, `speed` times faster than
 * real time; the run before `shownFromMs` is replayed but not shown.
 */
export interface RetryBudgetScene {
  readonly params: SimulationParams;
  readonly failure: { readonly rate: number; readonly fromMs: number; readonly toMs: number };
  readonly shownFromMs: number;
  readonly shownToMs: number;
  readonly speed: number;
  /** The window the outcome measures: the outage, or the steady part of a partial failure. */
  readonly measure: { readonly fromMs: number; readonly toMs: number };
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: RetryBudgetScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const outage = (budget: BudgetKind, shownToMs: number): RetryBudgetScene => ({
  params: { ...DEFAULT_PARAMS, budget },
  failure: { rate: 1, fromMs: 1000, toMs: 4000 },
  shownFromMs: 0,
  shownToMs,
  speed: 1.5,
  measure: { fromMs: 1000, toMs: 4000 },
});

const partial = (budget: BudgetKind): RetryBudgetScene => ({
  params: { ...DEFAULT_PARAMS, budget },
  failure: { rate: 0.2, fromMs: 1000, toMs: Number.POSITIVE_INFINITY },
  shownFromMs: 11_000,
  shownToMs: 31_000,
  speed: 3,
  measure: { fromMs: 11_000, toMs: 31_000 },
});

export const SCENES = {
  noBudget: outage("none", 6000),
  tokens: outage("grpc", 10_000),
  tokensPartial: partial("grpc"),
  ratioPartial: partial("ratio"),
} as const satisfies Record<string, RetryBudgetScene>;

/** Real milliseconds the scene plays before its last frame holds. */
export const playMs = (scene: RetryBudgetScene) =>
  (scene.shownToMs - scene.shownFromMs) / scene.speed;

export const failureRateAt =
  ({ failure }: RetryBudgetScene) =>
  (ms: number): number =>
    ms >= failure.fromMs && ms < failure.toMs ? failure.rate : 0;

/** Replays `scene` up to simulated time `ms` (clamped to what the scene shows). */
export function replayScene(scene: RetryBudgetScene, ms: number): RetryBudgetSimulation {
  return replay(
    scene.params,
    failureRateAt(scene),
    Math.min(scene.shownToMs, Math.max(scene.shownFromMs, ms)),
  );
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "maxAttempts",
        gloss:
          "요청 하나가 쓸 수 있는 최대 시도 수입니다. gRPC retryPolicy에서는 첫 시도를 포함합니다.",
      },
      {
        term: "retryThrottling",
        gloss:
          "gRPC의 재시도 제한입니다. 실패하면 토큰을 빼고 성공하면 더해, 토큰이 절반 이하로 떨어지면 재시도하지 않습니다.",
      },
      {
        term: "비율 예산",
        gloss: "실패 비율과 상관없이 요청 수의 일정 몫만큼 재시도를 허용합니다.",
      },
    ],
    chapters: [
      {
        keyword: "maxAttempts",
        title: "요청마다 3번까지 재시도하기",
        scene: SCENES.noBudget,
        body: [
          "Google은 요청마다 3번까지 시도합니다. gRPC retryPolicy의 **maxAttempts**도 첫 시도를 포함한 시도 수입니다. 이 시뮬레이션의 호출 코드는 초당 100번 호출하고 maxAttempts는 3입니다.",
          "1초부터 4초까지 모든 시도가 실패합니다. 실패한 호출은 시도가 남아 있는 한 [재시도](retry)합니다. 이 시뮬레이션에서 장애 3초 동안 호출당 시도는 2.9번입니다.",
        ],
        note: {
          kind: "limit",
          text: "요청마다 횟수만 묶으면 많은 요청이 함께 실패할 때 백엔드가 받는 시도가 3배 가까이 됩니다. Google SRE 책은 클라이언트별로 요청 중 재시도 비율이 10% 미만일 때만 재시도하면 이 증가가 보통 1.1배로 줄어든다고 설명합니다. 그렇다면 요청마다가 아니라 클라이언트 전체에서 재시도 양을 묶으면 어떨까요?",
        },
      },
      {
        keyword: "retryThrottling",
        title: "토큰으로 재시도 묶기",
        scene: SCENES.tokens,
        body: [
          "gRPC **retryThrottling**은 토큰을 maxTokens에서 시작합니다. 재시도할 수 있는 상태로 실패한 시도마다 토큰 1개를 빼고, 성공한 호출마다 tokenRatio만큼 더합니다. 토큰이 maxTokens의 절반 이하면 재시도하지 않습니다. 이 시뮬레이션은 maxTokens 100, tokenRatio 0.1을 씁니다.",
          "같은 장애에서 토큰이 절반 아래로 떨어지면 재시도가 멈추고, 첫 시도만 백엔드로 갑니다. 이 시뮬레이션에서 장애 3초 동안 호출당 시도는 1.13번입니다. 예산은 재시도만 막고 첫 시도는 그대로 보냅니다.",
        ],
        note: {
          kind: "cost",
          text: "grpc-go는 첫 시도의 실패에도 토큰을 빼서, 장애 중 토큰이 0까지 내려갑니다. 토큰은 성공으로만 찹니다. 이 시뮬레이션에서 초당 100건이 성공하면 토큰이 0에서 재시도가 다시 나가는 51 초과까지 5초쯤 걸립니다. 그렇다면 전면 장애가 아니라 시도 일부만 실패할 때는 어떻게 동작할까요?",
        },
      },
      {
        keyword: "retryThrottling",
        title: "실패 비율이 문턱을 넘으면 막기",
        scene: SCENES.tokensPartial,
        body: [
          "retryThrottling은 실패 대 성공 비율에 반응합니다. maxTokens 10, tokenRatio 0.1이면 이 비율이 약 10%를 넘을 때 재시도가 막힙니다. 실패가 드물면 토큰이 차 있어 재시도가 평소대로 나갑니다. 이 시뮬레이션에서 시도의 5%가 실패하면 막히는 재시도는 0건입니다.",
          "이 장면은 시도의 20%가 실패하기 시작하고 10초 지난 뒤부터 20초를 보여 줍니다. 백엔드에는 용량 제한이 없고, 시도는 서로 독립적으로 실패합니다.",
        ],
        note: {
          kind: "limit",
          text: "다시 보냈으면 성공했을 재시도까지 막힙니다. 이 시뮬레이션에서 시도의 20%가 실패하면 성공률은 예산 없이 99.1%, retryThrottling으로 79.9%입니다. 그렇다면 실패 비율이 아니라 요청 수에 맞춰 재시도 몫을 주면 어떨까요?",
        },
      },
      {
        keyword: "비율 예산",
        title: "요청 수에 비례해 예산 정하기",
        scene: SCENES.ratioPartial,
        body: [
          "**비율 예산**은 실패 비율과 상관없이 요청 수의 일정 몫을 재시도에 줍니다. __Finagle RetryBudget__은 기본으로 최근 10초 요청의 약 20%에 초당 10번을 더한 만큼 재시도를 허용합니다. 이 시뮬레이션은 Finagle RetryFilter처럼 요청마다 예산에 넣습니다.",
          "앞 장과 같은 20초를 보여 줍니다. 이 시뮬레이션에서 성공률은 99.1%로 예산이 없을 때와 같습니다.",
        ],
        note: {
          kind: "cost",
          text: "전면 장애에서도 허용한 몫만큼 재시도가 나가 부하가 늡니다. 이 시뮬레이션에서 장애 3초 동안 호출당 시도는 1.59번이고, 장애가 이어지면 1.3번입니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "maxAttempts",
        gloss:
          "The most attempts one request may make. In a gRPC retryPolicy it includes the first attempt.",
      },
      {
        term: "retryThrottling",
        gloss:
          "gRPC's retry limit. Failures take tokens and successes add them back, and once the tokens fall to half or below nothing is retried.",
      },
      {
        term: "Ratio budget",
        gloss: "Allows retries up to a fixed share of requests, whatever the failure ratio.",
      },
    ],
    chapters: [
      {
        keyword: "maxAttempts",
        title: "Up to 3 attempts per request",
        scene: SCENES.noBudget,
        body: [
          "Google allows up to three attempts per request. **maxAttempts** in a gRPC retryPolicy also counts the first attempt. In this simulation the caller makes 100 calls per second with maxAttempts 3.",
          "From 1 s to 4 s every attempt fails. A failed call is [retried](retry) while it has attempts left. In this simulation a call makes 2.9 attempts during the 3 s outage.",
        ],
        note: {
          kind: "limit",
          text: "A cap per request alone lets the backend receive close to 3 times the attempts when many requests fail together. The Google SRE book explains that retrying only while a client's ratio of retries to requests is below 10% usually cuts this growth to 1.1 times. So what if retries were bounded across the whole client instead of per request?",
        },
      },
      {
        keyword: "retryThrottling",
        title: "Bound retries with tokens",
        scene: SCENES.tokens,
        body: [
          "gRPC **retryThrottling** starts its tokens at maxTokens. Every attempt that fails with a retryable status takes 1 token, and every successful call adds tokenRatio. With tokens at or below half of maxTokens, nothing is retried. This simulation uses maxTokens 100 and tokenRatio 0.1.",
          "In the same outage, retries stop once the tokens fall below half, and only first attempts reach the backend. In this simulation a call makes 1.13 attempts during the 3 s outage. The budget stops retries only; first attempts still go out.",
        ],
        note: {
          kind: "cost",
          text: "grpc-go takes a token for a failed first attempt too, so an outage drains the tokens to 0. Only successes refill them. In this simulation, with 100 successful calls per second, climbing from 0 to above 51, where retries go out again, takes about 5 seconds. So how does it behave when only some attempts fail, not all?",
        },
      },
      {
        keyword: "retryThrottling",
        title: "When the failure ratio crosses the line",
        scene: SCENES.tokensPartial,
        body: [
          "retryThrottling reacts to the ratio of failures to successes. With maxTokens 10 and tokenRatio 0.1, retries are throttled once that ratio exceeds about 10%. When failures are rare, the tokens stay high and retries go out as usual. In this simulation, with 5% of attempts failing, no retry is suppressed.",
          "This scene shows 20 seconds starting 10 seconds after 20% of attempts begin to fail. The backend has no capacity limit, and attempts fail independently.",
        ],
        note: {
          kind: "limit",
          text: "Retries that would have succeeded are dropped too. In this simulation, with 20% of attempts failing, success is 99.1% without a budget and 79.9% with retryThrottling. So what if retries got a share in proportion to requests instead of the failure ratio?",
        },
      },
      {
        keyword: "Ratio budget",
        title: "A budget in proportion to requests",
        scene: SCENES.ratioPartial,
        body: [
          "A **ratio budget** gives retries a fixed share of requests whatever the failure ratio. Finagle's default __RetryBudget__ allows retries up to about 20% of the requests in the last 10 seconds plus 10 per second. This simulation deposits on every request, as Finagle's RetryFilter does.",
          "The scene shows the same 20 seconds as the last chapter. In this simulation success is 99.1%, the same as without a budget.",
        ],
        note: {
          kind: "cost",
          text: "During a full outage the allowed share is still retried, which adds load. In this simulation a call makes 1.59 attempts during the 3 s outage, and 1.3 while the outage goes on.",
        },
      },
    ],
  },
};
