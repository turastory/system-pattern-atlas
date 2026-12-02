import {
  BackoffSimulation,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/exponential-backoff/simulation";
import type { StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";
import type { BackoffPolicy } from "@/snippets/exponential-backoff/backoff";

// 사실 주장의 출처: research/claims/exponential-backoff.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run: the service is down from `downFromMs` to `downToMs`. */
export interface BackoffScene {
  readonly params: SimulationParams;
  readonly downFromMs: number;
  readonly downToMs: number;
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
  /** Whether the outcome names the longest wait left when the service came back. */
  readonly showRecovery: boolean;
}

export interface StoryChapter {
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: BackoffScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const scene = (
  policy: Partial<BackoffPolicy>,
  downFromMs: number,
  downToMs: number,
  runMs: number,
  showRecovery = false,
): BackoffScene => ({
  params: {
    ...THUMBNAIL_SCENARIO.params,
    policy: { ...THUMBNAIL_SCENARIO.params.policy, ...policy },
  },
  downFromMs,
  downToMs,
  runMs,
  showRecovery,
});

/** A cap far beyond any wait the run reaches: the model's stand-in for "no cap". */
export const NO_CAP_MS = 60_000;

export const SCENES = {
  fixed: scene({ backoffMultiplier: 1 }, 1000, 2200, 4000),
  exponential: scene({}, 1000, 2200, 4000),
  uncapped: scene({ maxAttempts: 8, maxBackoffMs: NO_CAP_MS }, 800, 2800, 5000, true),
  capped: scene({ maxAttempts: 8 }, 800, 2800, 5000, true),
} as const satisfies Record<string, BackoffScene>;

/** Replay step, as in the thumbnail. */
const STEP_MS = 50;

/** Replays `scene` from the start up to `ms`, keeping every attempt of the run. */
export function replayScene(
  { params, downFromMs, downToMs, runMs }: BackoffScene,
  ms: number,
): BackoffSimulation {
  const sim = new BackoffSimulation(params, 1, Infinity);
  const until = Math.min(ms, runMs);
  while (sim.now + STEP_MS <= until) {
    sim.advance(STEP_MS, sim.now >= downFromMs && sim.now < downToMs);
  }
  return sim;
}

export const STORY: Record<Locale, readonly StoryChapter[]> = {
  ko: [
    {
      title: "고정 간격으로 다시 보내기",
      scene: SCENES.fixed,
      body: [
        "클라이언트 8개가 한 번에 호출 하나씩 보내고, 호출이 끝나면 400ms 쉬고 다음 호출을 보냅니다. 실패한 시도는 100ms 뒤 다시 보내고, 첫 시도를 포함해 5번까지 시도합니다. 서비스는 1초부터 2.2초까지 모든 시도에 실패합니다.",
        "100ms 고정 간격이면 재시도 4번을 약 0.4초 만에 다 씁니다.",
      ],
      note: {
        kind: "limit",
        text: "그보다 긴 장애에서는 호출이 실패합니다. 이 시뮬레이션에서는 1.2초 장애 동안 서비스가 시도 52번을 받고, 호출 8개가 시도를 다 쓰고 실패합니다.",
      },
    },
    {
      title: "간격을 배수로 늘리기",
      scene: SCENES.exponential,
      body: [
        "지수 백오프는 실패할 때마다 대기 시간을 배수로 늘립니다. gRPC retryPolicy에 initialBackoff 0.1s, backoffMultiplier 2, maxBackoff 0.5s를 두면 재시도 4번을 약 1.2초(100+200+400+500ms)에 걸쳐 나눠 씁니다. gRPC는 이 간격에 0.8에서 1.2 사이 값을 곱합니다.",
        "첫 간격이 짧아 잠깐의 실패는 금방 다시 시도하고, 긴 장애에는 시도가 줄어듭니다. 이 시뮬레이션에서 같은 장애 동안 서비스가 받은 시도는 32번이고, 실패한 호출은 없습니다.",
      ],
      note: {
        kind: "limit",
        text: "지수 함수는 빨리 커집니다. 100ms를 10번 두 배로 늘리면 100초가 넘습니다.",
      },
    },
    {
      title: "상한 없이 늘리면",
      scene: SCENES.uncapped,
      body: [
        "Resilience4j는 waitDuration과 enableExponentialBackoff를 설정하고 exponentialMaxWaitDuration을 비우면 상한 없이 늘립니다. gRPC는 maxBackoff를 꼭 적어야 하므로, 이 장면은 모델에서만 상한을 없애고 시도를 8번까지 둡니다.",
        "장애는 0.8초부터 2초 동안 이어집니다. 대기가 100, 200, 400, 800, 1,600ms로 늘어나는 사이 서비스가 돌아옵니다.",
      ],
      note: {
        kind: "limit",
        text: "상한이 없으면 서비스가 돌아온 뒤에도 클라이언트는 이미 정한 긴 대기를 끝까지 채웁니다. 이 시뮬레이션에서는 복구 순간 대기 중이던 클라이언트 8개가 모두 1.2초 넘게 더 기다립니다.",
      },
    },
    {
      title: "상한 두기",
      scene: SCENES.capped,
      body: [
        "같은 장애와 시도 횟수에 maxBackoff 0.5s를 두면 간격은 500ms에서 더 늘지 않습니다. 이 시뮬레이션에서 복구 뒤 가장 긴 대기는 약 0.4초입니다.",
        "AWS Builders' Library는 상한을 두면 모든 클라이언트가 상한 간격으로 계속 재시도하게 되므로, 재시도 횟수를 제한하고 실패를 더 일찍 처리한다고 설명합니다. gRPC 호출 데드라인은 모든 시도에 함께 적용되므로, 대기 시간을 다 더한 값이 데드라인 안에 드는지도 확인합니다.",
        "백오프만으로는 함께 실패한 클라이언트가 함께 돌아옵니다. 간격에 무작위 값을 섞는 방법은 지터 항목에서 다룹니다.",
      ],
      note: {
        kind: "cost",
        text: "상한에 닿은 뒤로는 고정 간격 재시도와 같습니다. 장애가 길면 모든 클라이언트가 상한 간격마다 다시 시도합니다.",
      },
    },
  ],
  en: [
    {
      title: "Resend at a fixed interval",
      scene: SCENES.fixed,
      body: [
        "Eight clients each send one call at a time and pause 400 ms after a call ends. A failed attempt is resent after 100 ms, up to 5 attempts including the first. The service fails every attempt from 1 s to 2.2 s.",
        "At a fixed 100 ms the 4 retries are used up in about 0.4 s.",
      ],
      note: {
        kind: "limit",
        text: "In a longer outage the call fails. In this simulation the service receives 52 attempts during the 1.2 s outage, and 8 calls use up their attempts and fail.",
      },
    },
    {
      title: "Grow the interval by a multiplier",
      scene: SCENES.exponential,
      body: [
        "Exponential backoff multiplies the wait after every failure. A gRPC retryPolicy with initialBackoff 0.1s, backoffMultiplier 2 and maxBackoff 0.5s spreads the 4 retries over about 1.2 s (100+200+400+500 ms). gRPC multiplies each wait by a value between 0.8 and 1.2.",
        "The short first wait retries a brief failure quickly, and attempts thin out in a long outage. In this simulation the service receives 32 attempts during the same outage, and no call fails.",
      ],
      note: {
        kind: "limit",
        text: "Exponentials grow fast. 100 ms doubled 10 times is over 100 s.",
      },
    },
    {
      title: "Growing without a cap",
      scene: SCENES.uncapped,
      body: [
        "Resilience4j grows the wait without bound when waitDuration and enableExponentialBackoff are set and exponentialMaxWaitDuration is left empty. gRPC requires maxBackoff, so this scene removes the cap in the model only and allows up to 8 attempts.",
        "The outage lasts 2 s from 0.8 s. The service comes back while the waits grow through 100, 200, 400, 800 and 1,600 ms.",
      ],
      note: {
        kind: "limit",
        text: "Without a cap, clients sit out the long waits they already chose even after the service is back. In this simulation all 8 clients waiting at recovery wait more than 1.2 s longer.",
      },
    },
    {
      title: "Set a cap",
      scene: SCENES.capped,
      body: [
        "With the same outage and attempts and maxBackoff 0.5s, the interval stops growing at 500 ms. In this simulation the longest wait after recovery is about 0.4 s.",
        "The AWS Builders' Library explains that a cap leaves every client retrying at the cap interval, so Amazon limits the number of retries and handles failure earlier. A gRPC call deadline applies to all attempts together, so check that the waits add up to less than the deadline.",
        "Backoff alone brings clients that failed together back together. Mixing randomness into the wait is the jitter entry.",
      ],
      note: {
        kind: "cost",
        text: "Once the cap is reached, it is a fixed-interval retry. In a long outage every client retries at the cap interval.",
      },
    },
  ],
};
