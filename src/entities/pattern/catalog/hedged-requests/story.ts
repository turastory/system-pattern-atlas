import {
  BASE_PARAMS,
  HedgedRequestsSimulation,
  TICK_MS,
  type SimulationParams,
} from "@/entities/pattern/catalog/hedged-requests/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/hedged-requests.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run of the thumbnail's setting: three replicas, a read every 150 ms. */
export interface HedgeScene {
  readonly params: SimulationParams;
  /** Model time the run plays before its last frame holds. */
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: HedgeScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const RUN_MS = 2800;
const SLOWDOWN = {
  pauses: [],
  slowdowns: [{ fromMs: 800, toMs: 2200, factor: 4 }],
} as const satisfies Partial<SimulationParams>;

export const SCENES = {
  noHedge: { params: { ...BASE_PARAMS, hedgingDelayMs: null }, runMs: RUN_MS },
  allAtOnce: { params: { ...BASE_PARAMS, hedgingDelayMs: 0 }, runMs: RUN_MS },
  delayed: { params: BASE_PARAMS, runMs: RUN_MS },
  slowAll: { params: { ...BASE_PARAMS, ...SLOWDOWN }, runMs: RUN_MS },
  capped: {
    params: { ...BASE_PARAMS, ...SLOWDOWN, budget: { maxExtraLoad: 0.1, maxBalance: 2 } },
    runMs: RUN_MS,
  },
} as const satisfies Record<string, HedgeScene>;

/**
 * The scene's run moved forward tick by tick; starts over when asked for an earlier time, so a
 * looping scene costs a few ticks a frame.
 */
export class SceneReplay {
  sim!: HedgedRequestsSimulation;

  constructor(readonly scene: HedgeScene) {
    this.reset();
  }

  at(ms: number): this {
    const target = Math.floor(Math.min(ms, this.scene.runMs) / TICK_MS) * TICK_MS;
    if (this.sim.now > target) this.reset();
    if (target > this.sim.now) this.sim.advance(target - this.sim.now);
    return this;
  }

  private reset(): void {
    this.sim = new HedgedRequestsSimulation(this.scene.params);
  }
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "꼬리 지연",
        gloss:
          "요청 대부분보다 훨씬 늦게 끝나는 소수 요청의 지연입니다. 보통 p99 같은 높은 백분위로 봅니다.",
      },
      {
        term: "병렬 요청",
        gloss:
          "같은 요청을 처음부터 여러 복제본에 보내고 먼저 끝난 결과를 쓰는 방식입니다. AWS는 proactive retry라고도 부릅니다.",
      },
      {
        term: "hedgingDelay",
        gloss:
          "gRPC hedgingPolicy에서 응답이 없을 때 다음 사본을 보내기 전까지 기다리는 시간입니다.",
      },
      {
        term: "추가 부하",
        gloss:
          "헤지 사본 때문에 백엔드가 더 받는 시도입니다. 이 페이지는 읽기 수 대비 비율로 셉니다.",
      },
      {
        term: "maxExtraLoad",
        gloss:
          "Finagle 백업 요청이 보낼 수 있는 추가 부하의 상한입니다. 요청 수 대비 비율로 정합니다.",
      },
    ],
    chapters: [
      {
        keyword: "꼬리 지연",
        title: "응답 하나를 끝까지 기다리기",
        scene: SCENES.noHedge,
        body: [
          "서버 대부분이 빨라도 가끔 느린 서버가 전체 지연을 정합니다. 『The Tail at Scale』의 예에서 서버 하나가 보통 10ms에 답하고 100번에 1번 1초 걸립니다. 사용자 요청 하나가 이런 서버 100대의 응답을 모두 모아야 하면 요청의 63%가 1초를 넘깁니다. 이렇게 드물게 늦는 요청의 지연이 **꼬리 지연**입니다.",
          "이 장면은 읽기를 150ms마다 복제본 A, B, C에 차례로 보냅니다. 0.9초부터 1초 동안 B가 멈추면, B로 간 읽기는 B가 다시 움직일 때까지 기다립니다. 이 시뮬레이션에서 다른 읽기는 130~170ms에 끝나고 가장 느린 읽기는 980ms 걸립니다.",
        ],
        note: {
          kind: "limit",
          text: "느린 원인은 요청 자체보다 다른 작업의 간섭인 경우가 많습니다. 다른 복제본은 같은 읽기에 금방 답할 수 있습니다. 그렇다면 처음부터 두 복제본에 보내면 어떨까요?",
        },
      },
      {
        keyword: "병렬 요청",
        title: "처음부터 두 곳에 보내기",
        scene: SCENES.allAtOnce,
        body: [
          "같은 읽기를 처음부터 두 복제본에 보내고 먼저 온 응답을 씁니다. AWS Builders' Library는 이를 proactive retry, 곧 **병렬 요청**이라 부릅니다. 요청이 늘 중복으로 나가므로 장애 중에도 재시도 부하가 따로 늘지 않는 constant work 패턴이라고 설명합니다.",
          "gRPC는 __hedgingDelay__를 0s로 두거나 비우면 maxAttempts개의 RPC를 한꺼번에 보냅니다. 이 장면은 maxAttempts 2로 모든 읽기를 두 복제본에 보냅니다. 이 시뮬레이션에서 B가 멈춰도 가장 느린 읽기는 160ms입니다.",
        ],
        note: {
          kind: "cost",
          text: "복제본이 받는 시도가 두 배가 됩니다. 『The Tail at Scale』은 이런 단순한 구현이 대개 받아들이기 어려운 부하를 더한다고 합니다. 그렇다면 첫 응답이 늦을 때만 하나 더 보내면 어떨까요?",
        },
      },
      {
        keyword: "hedgingDelay",
        title: "늦을 때만 하나 더 보내기",
        scene: SCENES.delayed,
        body: [
          "헤지 요청은 첫 요청이 잠시 답하지 않을 때만 두 번째 요청을 보냅니다. 『The Tail at Scale』은 그 요청 종류의 95번째 백분위 지연을 넘길 때까지 기다리면 추가 부하가 약 5%로 묶인다고 합니다. Google BigTable 벤치마크에서는 10ms 뒤에 헤지를 보내 1,000개 값을 읽는 99.9번째 백분위 지연이 1,800ms에서 74ms로 줄었고, 요청은 2%만 늘었습니다.",
          "gRPC는 **hedgingDelay** 동안 성공 응답이 없으면 다음 RPC를 보냅니다. 성공 응답이 오면 남은 사본을 모두 취소합니다. 호출 [데드라인](deadline-propagation)은 사본 전체에 걸립니다. [재시도](retry)가 실패를 받은 뒤 다시 보낸다면, 헤지는 실패를 받기 전에 다시 보내는 셈입니다. gRPC에서 한 메서드는 재시도 정책과 헤지 정책 중 하나만 씁니다.",
          "이 장면은 정상 읽기가 모두 끝나는 170ms보다 조금 긴 200ms를 hedgingDelay로 둡니다. 이 시뮬레이션에서 B에 묶인 읽기는 C의 사본이 답해 가장 느린 읽기가 370ms로 줄고, 추가 시도는 11%입니다.",
        ],
        note: {
          kind: "limit",
          text: "이 방법은 지연의 원인이 여러 복제본에 함께 걸리지 않을 때만 효과가 있다고 『The Tail at Scale』은 말합니다. 그렇다면 모든 복제본이 함께 느려지면 어떻게 될까요?",
        },
      },
      {
        keyword: "추가 부하",
        title: "모든 복제본이 느릴 때도 헤지하기",
        scene: SCENES.slowAll,
        body: [
          "이 장면은 0.8초부터 1.4초 동안 모든 복제본이 4배 느려집니다. 이제 거의 모든 읽기가 200ms를 넘기므로 거의 모든 읽기에 사본이 나갑니다. 사본도 똑같이 느린 복제본으로 가서 먼저 끝나지 못합니다.",
          "이 시뮬레이션에서 **추가 부하**는 47%로 늘지만, 느려진 동안 시작한 읽기의 평균 지연은 헤지가 없을 때 378ms에서 351ms로 조금만 줄어듭니다.",
          "gRPC의 retryThrottling은 헤지 사본에도 적용되지만, 재시도 가능하거나 nonFatalStatusCodes에 든 상태 코드로 실패한 RPC만 실패로 셉니다. 느리지만 성공하는 RPC는 토큰을 줄이지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "느려진 백엔드에 사본이 쏟아져도 지연은 거의 그대로입니다. 그렇다면 사본의 양 자체에 상한을 두면 어떨까요?",
        },
      },
      {
        keyword: "maxExtraLoad",
        title: "추가 부하에 상한 두기",
        scene: SCENES.capped,
        body: [
          "Finagle의 백업 요청은 **maxExtraLoad**로 추가 부하의 상한을 정합니다. 응답이 없을 때 기다리는 시간은 최근 응답의 100 × (1 - maxExtraLoad)번째 백분위 지연입니다. 0.01이면 p99에서 백업을 보냅니다. 지연이 갑자기 바뀔 때를 대비해 maxExtraLoad로 만든 로컬 [재시도 예산](retry-budget)이 백업 수를 한 번 더 막습니다.",
          "이 장면은 앞 장면과 같은 느려짐에 읽기 1건당 사본 0.1건의 예산을 둡니다. 이 시뮬레이션에서 추가 부하는 5%로 묶이고, 느려진 동안의 평균 지연은 헤지가 없을 때와 비슷한 376ms입니다.",
        ],
        note: {
          kind: "cost",
          text: "예산은 부하만 막고, 모든 복제본이 느릴 때의 꼬리 지연은 줄이지 못합니다. 그리고 진 사본도 이미 실행됐을 수 있습니다. gRPC는 여러 번 실행해도 문제없는 메서드에만 헤지를 켜라고 하고, Finagle은 nonIdempotent로 표시한 엔드포인트에서 백업 요청을 끕니다. 멱등하지 않은 쓰기에 헤지를 쓰면 [중복 처리](duplicate-processing)가 생깁니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Tail latency",
        gloss:
          "The latency of the few requests that finish far later than most. It is usually read at a high percentile such as p99.",
      },
      {
        term: "Parallel requests",
        gloss:
          "Sending the same request to several replicas from the start and using whichever finishes first. AWS also calls it proactive retry.",
      },
      {
        term: "hedgingDelay",
        gloss:
          "In a gRPC hedgingPolicy, how long to wait without a response before sending the next copy.",
      },
      {
        term: "Extra load",
        gloss:
          "The additional attempts a backend receives because of hedged copies. This page counts it as a share of reads.",
      },
      {
        term: "maxExtraLoad",
        gloss:
          "The cap on the extra load Finagle's backup requests may send, set as a fraction of requests.",
      },
    ],
    chapters: [
      {
        keyword: "Tail latency",
        title: "Wait for the one response",
        scene: SCENES.noHedge,
        body: [
          "Even when most servers are fast, the occasional slow one sets the overall latency. In the example from The Tail at Scale, a server usually responds in 10 ms but takes one second for 1 request in 100. If a user request must collect responses from 100 such servers, 63% of user requests take more than one second. The latency of these rare late requests is the **tail latency**.",
          "This scene sends a read every 150 ms to replicas A, B and C in turn. When B pauses for one second from 0.9 s, reads sent to B wait until it moves again. In this simulation the other reads finish in 130 to 170 ms and the slowest takes 980 ms.",
        ],
        note: {
          kind: "limit",
          text: "The cause of the delay is often interference from other work rather than the request itself. Another replica could answer the same read quickly. So what if every read went to two replicas from the start?",
        },
      },
      {
        keyword: "Parallel requests",
        title: "Send to two replicas from the start",
        scene: SCENES.allAtOnce,
        body: [
          "Send the same read to two replicas from the start and use the first response. The Amazon Builders' Library calls this proactive retry, also known as **parallel requests**. Because the redundant requests are always made, it follows the constant work pattern: no extra retry load is added when they become needed.",
          "In gRPC, a __hedgingDelay__ of 0s, or none at all, sends all maxAttempts RPCs at once. This scene uses maxAttempts 2 and sends every read to two replicas. In this simulation the slowest read takes 160 ms even while B pauses.",
        ],
        note: {
          kind: "cost",
          text: "The replicas receive twice the attempts. The Tail at Scale says naive implementations like this typically add unacceptable load. So what if a second copy went out only when the first response is late?",
        },
      },
      {
        keyword: "hedgingDelay",
        title: "Send a copy only when late",
        scene: SCENES.delayed,
        body: [
          "A hedged request sends a second request only when the first has gone unanswered for a while. The Tail at Scale says that waiting until the first has been outstanding longer than the 95th-percentile expected latency for its class limits the extra load to about 5%. In a Google BigTable benchmark, a hedge sent after 10 ms cut the 99.9th-percentile latency of reading 1,000 values from 1,800 ms to 74 ms while sending just 2% more requests.",
          "gRPC sends the next RPC once **hedgingDelay** has passed without a successful response. When a successful response arrives, it cancels every outstanding copy. The call [deadline](deadline-propagation) applies to all the copies together. Where a [retry](retry) resends after a failure arrives, a hedge resends before any failure arrives. In gRPC a method uses either a retry policy or a hedging policy, not both.",
          "This scene uses 200 ms as hedgingDelay, a little longer than the 170 ms every normal read finishes in. In this simulation the copy on C answers the reads stuck on B, the slowest read drops to 370 ms, and extra attempts are 11%.",
        ],
        note: {
          kind: "limit",
          text: "The Tail at Scale says this works only when the cause of the delay does not tend to affect several replicas at once. So what happens when every replica slows down together?",
        },
      },
      {
        keyword: "Extra load",
        title: "Hedge while every replica is slow",
        scene: SCENES.slowAll,
        body: [
          "In this scene every replica works 4 times slower for 1.4 s from 0.8 s. Almost every read now passes 200 ms, so almost every read gets a copy. The copy goes to an equally slow replica and seldom finishes first.",
          "In this simulation the **extra load** rises to 47%, while the mean latency of reads started during the slowdown only drops from 378 ms without hedging to 351 ms.",
          "gRPC's retryThrottling also applies to hedged copies, but it counts as failures only RPCs that fail with a retryable status or one of the nonFatalStatusCodes. RPCs that are slow but succeed take no tokens.",
        ],
        note: {
          kind: "limit",
          text: "Copies pour into a slowed backend and latency barely changes. So what if the number of copies itself had a cap?",
        },
      },
      {
        keyword: "maxExtraLoad",
        title: "Cap the extra load",
        scene: SCENES.capped,
        body: [
          "Finagle's backup requests cap the extra load with **maxExtraLoad**. The wait before a backup is the 100 × (1 - maxExtraLoad)th percentile of recent latencies, so 0.01 sends backups at p99. A local [retry budget](retry-budget) built from maxExtraLoad also limits backups in case latency shifts suddenly.",
          "This scene has the same slowdown as the last one with a budget of 0.1 copies per read. In this simulation the extra load stays at 5%, and the mean latency during the slowdown is 376 ms, close to having no hedging.",
        ],
        note: {
          kind: "cost",
          text: "The budget only limits load; it does not shorten the tail when every replica is slow. And a losing copy may already have run. gRPC says to enable hedging only for methods that are safe to execute multiple times, and Finagle disables backup requests for endpoints marked nonIdempotent. Hedging writes that are not idempotent leads to [duplicate processing](duplicate-processing).",
        },
      },
    ],
  },
};
