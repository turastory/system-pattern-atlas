import {
  POLICY,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/jitter/simulation";
import {
  axisFor,
  peakBin,
  traceRun,
  type Axis,
  type RunTrace,
} from "@/entities/pattern/catalog/jitter/stage";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/jitter.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops: the thumbnail's burst with one jitter kind. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const scene = (kind: SimulationParams["kind"]): SimulationParams => ({
  ...THUMBNAIL_SCENARIO.params,
  policy: POLICY,
  kind,
});

export const SCENES = {
  none: scene("none"),
  full: scene("full"),
  equal: scene("equal"),
  decorrelated: scene("decorrelated"),
} as const satisfies Record<string, SimulationParams>;

/** Most bars one chapter's histogram draws. */
const MAX_BINS = 70;

export interface StoryRuns {
  readonly traces: ReadonlyMap<SimulationParams, RunTrace>;
  /** One time axis for every chapter, so a short run reads as short next to a long one. */
  readonly axis: Axis;
  /** One bar height for every chapter. */
  readonly peak: number;
}

let runs: StoryRuns | null = null;

/** Every chapter's run, traced once: they never change. */
export function storyRuns(): StoryRuns {
  if (runs) return runs;
  const traces = new Map(Object.values(SCENES).map((params) => [params, traceRun(params)]));
  const all = [...traces.values()];
  const axis = axisFor(all, MAX_BINS);
  runs = { traces, axis, peak: peakBin(all, axis.binMs, axis.maxMs) };
  return runs;
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "지수 백오프",
        gloss: "실패할 때마다 다음 재시도까지의 대기 시간을 배수로 늘립니다.",
        slug: "exponential-backoff",
      },
      {
        term: "full jitter",
        gloss: "0부터 계산한 간격 사이에서 대기를 무작위로 고릅니다.",
      },
      {
        term: "equal jitter",
        gloss: "계산한 간격의 절반은 항상 기다리고, 나머지 절반에서 무작위로 고릅니다.",
      },
      {
        term: "decorrelated jitter",
        gloss: "직전 대기를 바탕으로 다음 대기의 범위를 정하고 그 안에서 무작위로 고릅니다.",
      },
    ],
    chapters: [
      {
        keyword: "지수 백오프",
        title: "지터 없이 다시 보내기",
        scene: SCENES.none,
        body: [
          "클라이언트 100개가 같은 순간 호출하고, 서버는 초당 500개까지만 받고 나머지는 바로 거절합니다. 거절된 클라이언트는 Resilience4j 설정(waitDuration 100ms, 배수 2, 상한 2초)대로 기다렸다가 다시 시도합니다.",
          "같은 공식으로 백오프를 계산하면 재시도 시각도 같아집니다. 같은 순간 실패한 클라이언트가 같은 시각에 다시 몰리고, 이 시뮬레이션에서 서버는 그때마다 대부분을 다시 거절합니다.",
        ],
        note: {
          kind: "limit",
          text: "**지수 백오프**만 쓰면 호출이 점점 드물어져도 여전히 묶음으로 몰립니다. 이 시뮬레이션에서 재시도는 100, 300, 700, 1500, 3100ms 무렵에만 몰리고, 클라이언트 100개가 모두 성공하는 데 시도 361번과 3.15초가 걸립니다. 그렇다면 대기 시간에 무작위 값을 섞어 재시도 시각을 흩으면 어떨까요?",
        },
      },
      {
        keyword: "full jitter",
        title: "0부터 간격 사이에서 고르기",
        scene: SCENES.full,
        body: [
          "**full jitter**는 0부터 계산한 간격 사이에서 대기를 고릅니다. 대기는 random(0, min(상한, 처음 간격 × 2^n))입니다. AWS SDK와 Envoy가 이 방식을 씁니다.",
          "재시도가 낮고 넓게 퍼집니다. 이 시뮬레이션에서는 시도 239번에 0.4초 만에 모두 성공합니다. Brooker의 시뮬레이션에서도 클라이언트 100개가 경합할 때 full jitter는 호출 수를 절반 넘게 줄이고 완료 시간도 크게 줄였습니다.",
        ],
        note: {
          kind: "limit",
          text: "full jitter는 대기가 0에 가까울 수 있습니다. 그렇다면 계산한 간격의 일부는 항상 기다리게 하면 어떨까요?",
        },
      },
      {
        keyword: "equal jitter",
        title: "간격의 절반은 남기기",
        scene: SCENES.equal,
        body: [
          "**equal jitter**는 계산한 간격의 절반을 항상 남기고, 나머지 절반에서 고릅니다. 대기는 v/2 + random(0, v/2)라서 아주 짧은 대기가 없습니다.",
          "Brooker의 비교에서는 equal jitter가 full jitter보다 일을 조금 더 하고 시간은 훨씬 오래 걸렸습니다. 이 시뮬레이션에서도 시도 252번에 0.55초입니다.",
        ],
        note: {
          kind: "cost",
          text: "짧은 대기를 막는 대신 모두 성공하기까지 더 오래 걸립니다. 범위를 정하는 기준을 고정된 간격에서 직전 대기로 바꾸는 방법도 있습니다.",
        },
      },
      {
        keyword: "decorrelated jitter",
        title: "직전 대기에서 범위 정하기",
        scene: SCENES.decorrelated,
        body: [
          "**decorrelated jitter**는 직전 대기에서 다음 범위를 정합니다. 다음 대기는 min(상한, random(처음 간격, 직전 대기 × 3))입니다.",
          "Brooker의 비교에서는 full jitter보다 호출이 많고 시간은 조금 짧았습니다. 이 시뮬레이션에서는 반대로 호출이 가장 적습니다(195번). 완료 시간은 난수 시드에 따라 full jitter보다 짧기도 하고 길기도 하며, 이 장면에서는 0.79초입니다. 모델이 다르면 순위도 달라질 수 있습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Exponential backoff",
        gloss: "Multiplies the wait before the next retry after every failure.",
        slug: "exponential-backoff",
      },
      {
        term: "Full jitter",
        gloss: "Picks the wait at random between 0 and the computed interval.",
      },
      {
        term: "Equal jitter",
        gloss:
          "Always waits half of the computed interval and picks the rest at random within the other half.",
      },
      {
        term: "Decorrelated jitter",
        gloss: "Sets the range of the next wait from the last wait and picks at random within it.",
      },
    ],
    chapters: [
      {
        keyword: "Exponential backoff",
        title: "Retry without jitter",
        scene: SCENES.none,
        body: [
          "100 clients call at the same moment, and the server takes up to 500 per second and rejects the rest at once. A rejected client waits as the Resilience4j settings say (waitDuration 100ms, multiplier 2, cap 2s) and tries again.",
          "When every client computes its backoff with the same formula, the retries land at the same time too. Clients that failed together come back together, and in this simulation the server rejects most of them again each time.",
        ],
        note: {
          kind: "limit",
          text: "**Exponential backoff** alone makes calls sparser, but they still arrive in clusters. In this simulation retries only arrive around 100, 300, 700, 1500 and 3100 ms, and getting all 100 clients through takes 361 attempts and 3.15 s. So what if randomness in the wait spread the retry times?",
        },
      },
      {
        keyword: "Full jitter",
        title: "Pick between 0 and the interval",
        scene: SCENES.full,
        body: [
          "**Full jitter** picks the wait between 0 and the computed interval: random(0, min(cap, base × 2^n)). The AWS SDK and Envoy work this way.",
          "Retries spread into a low, wide band. In this simulation all clients get through in 0.4 s with 239 attempts. In Brooker's simulation of 100 contending clients, full jitter also cut calls by more than half and the completion time by a lot.",
        ],
        note: {
          kind: "limit",
          text: "With full jitter a wait can be close to 0. So what if part of the computed interval were always waited out?",
        },
      },
      {
        keyword: "Equal jitter",
        title: "Keep half of the interval",
        scene: SCENES.equal,
        body: [
          "**Equal jitter** always keeps half of the computed interval and picks within the other half: v/2 + random(0, v/2), so no wait is very short.",
          "In Brooker's comparison equal jitter did slightly more work than full jitter and took much longer. In this simulation too it takes 252 attempts and 0.55 s.",
        ],
        note: {
          kind: "cost",
          text: "It prevents very short waits, and getting everyone through takes longer. Another way bases the range on the last wait instead of a fixed interval.",
        },
      },
      {
        keyword: "Decorrelated jitter",
        title: "Base the range on the last wait",
        scene: SCENES.decorrelated,
        body: [
          "**Decorrelated jitter** sets the next range from the last wait: min(cap, random(base, last wait × 3)).",
          "In Brooker's comparison it made more calls than full jitter and took slightly less time. In this simulation it is the reverse on calls: the fewest (195). Its completion time is shorter or longer than full jitter's depending on the random seed; in this scene it is 0.79 s. A different model can rank them differently.",
        ],
      },
    ],
  },
};
