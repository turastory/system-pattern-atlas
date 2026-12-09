import {
  CircuitBreakerSimulation,
  THUMBNAIL_SCENARIO,
  type Call,
  type SimulationParams,
} from "@/entities/pattern/catalog/circuit-breaker/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";
import type { CircuitBreakerConfig } from "@/snippets/circuit-breaker/circuitBreaker";

// 사실 주장의 출처: research/claims/circuit-breaker.tsv (guide.ts와 같은 주장만 씁니다)

/**
 * One fixed run: the client calls at the thumbnail's 4 calls/s, and from `outageFromMs` to
 * `outageToMs` each call fails with probability `failureRate`.
 */
export interface BreakerScene {
  readonly params: SimulationParams;
  /** False draws the run as a client with no breaker (its threshold is above 100%, so it never opens). */
  readonly breaker: boolean;
  readonly failureRate: number;
  readonly outageFromMs: number;
  readonly outageToMs: number;
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: BreakerScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const scene = (
  config: Partial<CircuitBreakerConfig>,
  outage: { readonly failureRate: number; readonly fromMs: number; readonly toMs: number },
  runMs: number,
  breaker = true,
): BreakerScene => ({
  params: {
    ...THUMBNAIL_SCENARIO.params,
    config: { ...THUMBNAIL_SCENARIO.params.config, ...config },
  },
  breaker,
  failureRate: outage.failureRate,
  outageFromMs: outage.fromMs,
  outageToMs: outage.toMs,
  runMs,
});

const OUTAGE = { failureRate: 1, fromMs: 1000, toMs: Infinity } as const;

const SCENES = {
  none: scene({ failureRateThreshold: 101 }, OUTAGE, 5000, false),
  opens: scene({}, OUTAGE, 3000),
  recovers: scene({}, { ...OUTAGE, toMs: 3500 }, 6500),
  smallWindow: scene(
    { slidingWindowSize: 4, minimumNumberOfCalls: 4 },
    { failureRate: 0.3, fromMs: 0, toMs: Infinity },
    7000,
  ),
} as const satisfies Record<string, BreakerScene>;

export function failureRateAt(scene: BreakerScene, ms: number): number {
  return ms >= scene.outageFromMs && ms < scene.outageToMs ? scene.failureRate : 0;
}

/** Replay step, as in the thumbnail. */
const STEP_MS = 50;

/**
 * The scene's run moved forward in the thumbnail's 50 ms steps, keeping every call (the model
 * keeps only the last 1.5 s for packets). Starts over when asked for an earlier time.
 */
export class SceneReplay {
  sim!: CircuitBreakerSimulation;
  readonly history: Call[] = [];

  constructor(readonly scene: BreakerScene) {
    this.reset();
  }

  at(ms: number): this {
    const target = Math.floor(Math.min(ms, this.scene.runMs) / STEP_MS) * STEP_MS;
    if (this.sim.now > target) this.reset();
    while (this.sim.now + STEP_MS <= target) {
      this.sim.advance(STEP_MS, failureRateAt(this.scene, this.sim.now));
      const last = this.history.at(-1)?.id ?? 0;
      this.history.push(...this.sim.calls.filter((call) => call.id > last));
    }
    return this;
  }

  /** Calls in the run so far by what happened to them, and how often the breaker opened. */
  counts(): { reached: number; failed: number; rejected: number; opened: number } {
    return {
      reached: this.history.filter((call) => call.outcome !== "rejected").length,
      failed: this.history.filter((call) => call.outcome === "failure").length,
      rejected: this.history.filter((call) => call.outcome === "rejected").length,
      opened: this.sim.transitions.filter((transition) => transition.to === "OPEN").length,
    };
  }

  private reset(): void {
    this.sim = new CircuitBreakerSimulation(this.scene.params);
    this.history.length = 0;
  }
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "연쇄 장애",
        gloss:
          "한 의존성의 장애가 그 의존성을 부르는 쪽의 자원을 묶어, 호출하는 쪽까지 멈추는 일입니다.",
        slug: "cascading-failure",
      },
      {
        term: "최소 호출 수",
        gloss: "브레이커가 실패율을 계산하기 전에 기록해야 하는 호출 수입니다.",
      },
      {
        term: "OPEN",
        gloss:
          "호출을 보내지 않고 바로 거절하는 브레이커 상태입니다. 실패율이 기준과 같거나 크면 CLOSED에서 이 상태로 바뀝니다.",
      },
      {
        term: "HALF_OPEN",
        gloss:
          "대기 시간이 지난 뒤 정해진 수의 시험 호출만 보내는 상태입니다. 시험 결과에 따라 다시 열거나 닫습니다.",
      },
      {
        term: "슬라이딩 윈도",
        gloss: "브레이커가 실패율을 계산할 때 보는 최근 호출 기록입니다.",
        slug: "sliding-window",
      },
    ],
    chapters: [
      {
        keyword: "연쇄 장애",
        title: "장애 난 의존성을 계속 부르기",
        scene: SCENES.none,
        body: [
          "네트워크 너머의 원격 서비스, DB, 외부 API가 장애 나면 느린 응답이나 타임아웃 대기로 이어집니다.",
          "이 장면은 브레이커 없이 서비스를 초당 4번 부릅니다. 1초부터 서비스가 모든 호출에 실패하지만, 호출은 계속 서비스까지 가서 실패합니다.",
        ],
        note: {
          kind: "limit",
          text: "호출하는 쪽 자원은 한정돼 있습니다. 스레드와 커넥션 풀에 느린 실패가 쌓이면 호출하는 쪽도 멈춥니다. 이렇게 장애가 호출하는 쪽으로 번지는 것이 **연쇄 장애**입니다. 그렇다면 실패가 이어지는 동안에는 호출을 보내지 않고 바로 실패시키면 어떨까요?",
        },
      },
      {
        keyword: "OPEN",
        title: "실패율이 기준을 넘으면 열기",
        scene: SCENES.opens,
        body: [
          "브레이커는 CLOSED 동안 최근 호출 결과를 기록합니다. Resilience4j는 **최소 호출 수**가 기록되기 전에는 실패율을 계산하지 않고, 실패율이 기준과 같거나 크면 **OPEN**으로 바꿉니다. OPEN 동안은 호출을 보내지 않고 __CallNotPermittedException__으로 바로 거절합니다.",
          "이 장면은 최근 6회를 윈도로, 최소 호출 수 6, 실패율 기준 50%를 둡니다. 1초부터 서비스가 모든 호출에 실패하면 윈도의 절반이 실패로 차는 순간 회로가 열리고, 그 뒤 호출은 서비스에 가지 않고 바로 실패합니다.",
        ],
        note: {
          kind: "limit",
          text: "OPEN 동안은 모든 호출을 거절합니다. 서비스가 복구됐는지는 호출을 다시 보내 봐야 압니다. 그렇다면 언제, 몇 번이나 다시 보내 볼까요?",
        },
      },
      {
        keyword: "HALF_OPEN",
        title: "기다린 뒤 시험 호출로 닫기",
        scene: SCENES.recovers,
        body: [
          "Resilience4j는 OPEN에서 대기 시간이 지나도 호출이 와야 **HALF_OPEN**으로 바꿉니다. HALF_OPEN은 정해진 수의 시험 호출만 보내고 나머지는 거절합니다. 시험 호출의 실패율이 기준 이상이면 다시 열고, 기준 아래면 닫습니다.",
          "이 장면은 대기 1.5초, 시험 호출 2번을 둡니다. 서비스는 1초부터 3.5초까지 실패합니다. 첫 시험 호출은 장애 중이라 실패해 다시 열리고, 다음 시험 호출이 성공하자 회로가 닫힙니다.",
        ],
        note: {
          kind: "cost",
          text: "열린 동안 정상 요청도 거절합니다. 이 장면에서도 서비스가 3.5초에 복구된 뒤 다음 대기가 끝날 때까지 호출이 거절됩니다. [대체 응답](graceful-degradation)이 없으면 사용자가 오류를 봅니다. 그리고 회로가 언제 열리는지는 실패율을 계산하는 윈도에 달려 있습니다. 그렇다면 윈도는 얼마나 크게 둬야 할까요?",
        },
      },
      {
        keyword: "슬라이딩 윈도",
        title: "윈도 크기 고르기",
        scene: SCENES.smallWindow,
        body: [
          "**슬라이딩 윈도**와 최소 호출 수가 결과를 가릅니다. 작으면 우연한 실패에 열리고, 크면 장애를 늦게 알아챕니다. 호출이 드물면 최소 호출 수가 거의 차지 않아 브레이커가 판단하지 못합니다.",
          "이 장면은 윈도와 최소 호출 수를 4로 줄이고, 서비스가 처음부터 호출의 30%에 실패하게 둡니다. 호출 대부분이 성공해도 최근 4회 중 2번이 실패하면 실패율 50%라 회로가 열립니다. 이 시뮬레이션에서 7초 동안 회로가 3번 열립니다.",
          "Shopify는 파라미터를 잘못 정하면 장애 중 필요한 워커 사용률이 치솟아 브레이커가 없는 것과 비슷해진다고 계산식으로 보였습니다. 설정 하나로 263%를 4%로 낮춘 예도 있습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Cascading failure",
        gloss:
          "A failing dependency ties up the resources of whoever calls it, until the caller stops too.",
        slug: "cascading-failure",
      },
      {
        term: "Minimum number of calls",
        gloss: "How many calls the breaker must record before it computes a failure rate.",
      },
      {
        term: "OPEN",
        gloss:
          "The breaker state that rejects calls at once without sending them. The breaker moves here from CLOSED when the failure rate is at or above the threshold.",
      },
      {
        term: "HALF_OPEN",
        gloss:
          "The state after the wait that lets only a set number of trial calls through. The trials decide whether it opens again or closes.",
      },
      {
        term: "Sliding window",
        gloss: "The record of recent calls the breaker computes the failure rate over.",
        slug: "sliding-window",
      },
    ],
    chapters: [
      {
        keyword: "Cascading failure",
        title: "Keep calling a failed dependency",
        scene: SCENES.none,
        body: [
          "When a remote service, database or external API across the network fails, callers get slow responses or wait for timeouts.",
          "This scene calls the service 4 times per second with no breaker. From 1 s on the service fails every call, but each call still goes all the way to the service and fails.",
        ],
        note: {
          kind: "limit",
          text: "The caller's resources are limited. When slow failures pile up in its threads and connection pools, the caller stops too. A failure spreading to its callers like this is a **cascading failure**. So what if calls were not sent at all, and failed at once, while failures keep coming?",
        },
      },
      {
        keyword: "OPEN",
        title: "Open when the failure rate crosses the threshold",
        scene: SCENES.opens,
        body: [
          "While CLOSED, the breaker records the results of recent calls. Resilience4j doesn't compute the failure rate before the **minimum number of calls** is recorded, and moves to **OPEN** when the rate is equal to or above the threshold. While OPEN it doesn't send calls and rejects them at once with __CallNotPermittedException__.",
          "This scene uses the last 6 calls as the window, a minimum of 6 calls and a 50% threshold. When the service fails every call from 1 s on, the circuit opens as soon as half the window is failures, and later calls fail at once without reaching the service.",
        ],
        note: {
          kind: "limit",
          text: "While OPEN, every call is rejected. Whether the service has recovered can only be known by sending calls again. So when, and how many, should be sent?",
        },
      },
      {
        keyword: "HALF_OPEN",
        title: "Wait, then close on trial calls",
        scene: SCENES.recovers,
        body: [
          "Resilience4j moves from OPEN to **HALF_OPEN** only when a call arrives after the wait. HALF_OPEN lets a set number of trial calls through and rejects the rest. If the trials fail at or above the threshold it opens again; below it, it closes.",
          "This scene waits 1.5 s and allows 2 trial calls. The service fails from 1 s to 3.5 s. The first trials come during the outage and fail, so the circuit opens again; the next trials succeed and the circuit closes.",
        ],
        note: {
          kind: "cost",
          text: "While open, the breaker rejects healthy requests too. In this scene calls are still rejected after the service recovers at 3.5 s, until the next wait ends. Without a [fallback](graceful-degradation), users see errors. And when the circuit opens depends on the window the failure rate is computed over. So how large should that window be?",
        },
      },
      {
        keyword: "Sliding window",
        title: "Choose the window size",
        scene: SCENES.smallWindow,
        body: [
          "The **sliding window** and the minimum number of calls decide the outcome. Too small, and chance failures open the circuit; too large, and the breaker notices outages late. When calls are rare, the minimum is seldom reached and the breaker can't judge.",
          "This scene shrinks the window and the minimum to 4 and has the service fail 30% of calls from the start. Most calls succeed, yet 2 failures in the last 4 calls make a 50% failure rate and open the circuit. In this simulation the circuit opens 3 times in 7 s.",
          "Shopify showed with a formula that badly chosen parameters can push the worker utilization needed during an outage so high that it is close to having no breaker. In one example a single setting took it from 263% to 4%.",
        ],
      },
    ],
  },
};
