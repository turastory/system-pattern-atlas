import {
  LoadSheddingSimulation,
  THUMBNAIL_SCENARIO,
  type Bucket,
  type SimulationParams,
} from "@/entities/pattern/catalog/load-shedding/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/load-shedding.tsv (guide.ts와 같은 주장만 씁니다)

/**
 * One fixed run. The run starts `warmupMs` before what the scene shows, then the scene plays
 * `shownMs` of simulated time `speed` times faster than real time.
 */
export interface LoadScene {
  readonly params: SimulationParams;
  readonly warmupMs: number;
  readonly shownMs: number;
  readonly speed: number;
  /** Shown time (after the warmup) when the surge holds at its peak, and when it ends. */
  readonly overload: { readonly fromMs: number; readonly toMs: number } | null;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: LoadScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** The thumbnail's run: 120/s, climbing to 240/s from 2 s to 4 s, back to 120/s at 9 s. */
const surge = (mode: SimulationParams["mode"]): LoadScene => ({
  params: { ...THUMBNAIL_SCENARIO.base, mode },
  warmupMs: THUMBNAIL_SCENARIO.warmupMs,
  shownMs: 12_000,
  speed: 2,
  overload: { fromMs: 4000, toMs: 9000 },
});

export const SCENES = {
  none: surge("none"),
  queueTimeout: surge("queue-timeout"),
  adaptive: surge("adaptive-concurrency"),
  minRtt: {
    params: {
      ...THUMBNAIL_SCENARIO.base,
      mode: "adaptive-concurrency",
      load: [{ atMs: 0, rps: 120 }],
    },
    warmupMs: 0,
    shownMs: 3000,
    speed: 1,
    overload: null,
  },
} as const satisfies Record<string, LoadScene>;

/** Real milliseconds the scene plays before its last frame holds. */
export const playMs = (scene: LoadScene) => scene.shownMs / scene.speed;

/** Advances `sim` (a run of `scene`) to shown time `ms`, in whole ticks. */
export function advanceTo(sim: LoadSheddingSimulation, scene: LoadScene, ms: number): void {
  const target = scene.warmupMs + Math.floor(Math.min(ms, scene.shownMs) / 10) * 10;
  if (sim.now < target) sim.advance(target - sim.now);
}

/** Replays `scene` from the start up to shown time `ms`. */
export function replayScene(scene: LoadScene, ms: number): LoadSheddingSimulation {
  const sim = new LoadSheddingSimulation(scene.params);
  advanceTo(sim, scene, ms);
  return sim;
}

/**
 * A run of `scene` advanced forward between frames instead of replayed from 0 each frame (the
 * queue without shedding holds hundreds of requests). Starts over when the loop wraps.
 */
export class SceneReplay {
  private sim: LoadSheddingSimulation;

  constructor(private readonly scene: LoadScene) {
    this.sim = new LoadSheddingSimulation(scene.params);
  }

  /** The run at shown time `ms`. */
  at(ms: number): LoadSheddingSimulation {
    const target = this.scene.warmupMs + Math.floor(Math.min(ms, this.scene.shownMs) / 10) * 10;
    if (this.sim.now > target) this.sim = new LoadSheddingSimulation(this.scene.params);
    advanceTo(this.sim, this.scene, ms);
    return this.sim;
  }
}

/** Answers within the client's timeout between two shown times. */
export function goodputBetween(
  scene: LoadScene,
  buckets: readonly Bucket[],
  fromMs: number,
  toMs: number,
): number {
  return buckets
    .filter((b) => b.startMs >= scene.warmupMs + fromMs && b.startMs < scene.warmupMs + toMs)
    .reduce((sum, b) => sum + b.counters.ok, 0);
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "goodput",
        gloss: "처리량 중에서 클라이언트가 떠나기 전에 성공으로 끝난 요청의 양입니다.",
      },
      {
        term: "큐 대기 한도",
        gloss: "요청이 큐에서 기다릴 수 있는 시간의 상한입니다. 넘긴 요청은 꺼낼 때 버립니다.",
      },
      {
        term: "동시 처리 한도",
        gloss:
          "서버가 한 번에 처리하는 요청 수의 상한입니다. 넘는 요청은 큐에 넣지 않고 바로 거절합니다.",
      },
      {
        term: "Little의 법칙",
        gloss: "동시 처리 수가 평균 RPS에 평균 지연을 곱한 값과 같다는 관계입니다.",
        slug: "littles-law",
      },
      {
        term: "minRTT",
        gloss:
          "Envoy adaptive_concurrency가 한도를 min_concurrency로 낮춘 채 재는 지연입니다. 동시 처리 한도를 이 값에 견주어 계산합니다.",
      },
      {
        term: "재시도 예산",
        gloss: "재시도가 전체 요청에서 차지할 수 있는 비율의 상한입니다.",
        slug: "retry-budget",
      },
    ],
    chapters: [
      {
        keyword: "goodput",
        title: "차단 없이 모두 받기",
        scene: SCENES.none,
        body: [
          "서버는 워커 8개로 요청 하나를 약 50ms에 처리합니다(용량 약 160/s). 평소 요청은 120/s이고, 클라이언트는 1초 안에 답을 못 받으면 떠납니다. 이 장면에서 요청은 2초부터 4초까지 240/s로 오르고 9초에 120/s로 돌아옵니다.",
          "일이 자원보다 많으면 서버는 느려지고, 지연이 클라이언트 타임아웃을 넘으면 요청이 실패하기 시작합니다. 서버는 클라이언트가 떠난 요청도 큐에서 꺼내 처리합니다. 클라이언트가 떠나기 전에 성공으로 끝난 요청의 양을 **goodput**이라고 합니다. 이 시뮬레이션에서 goodput은 0까지 떨어집니다.",
        ],
        note: {
          kind: "limit",
          text: "클라이언트가 떠난 뒤 끝낸 일은 모두 낭비입니다. 큐에 남은 요청 때문에, 이 시뮬레이션에서는 요청이 120/s로 줄어든 뒤 3초 동안도 goodput이 0입니다. AWS Builders' Library는 과부하 상황에서 가장 하지 말아야 할 일이 일을 낭비하는 것이라고 말합니다. 그렇다면 큐에서 너무 오래 기다린 요청은 처리하지 않고 버리면 어떨까요?",
        },
      },
      {
        keyword: "큐 대기 한도",
        title: "오래 기다린 요청 버리기",
        scene: SCENES.queueTimeout,
        body: [
          "Amazon은 요청이 큐에 머문 시간에 상한을 두고, 너무 오래된 요청은 꺼낼 때 버리며, 프로토콜이 허락하면 LIFO 큐를 씁니다. 이 장면의 서버는 **큐 대기 한도**를 500ms로 두고, 그보다 오래 기다린 요청을 꺼낼 때 503으로 답합니다.",
          "Google SRE 책은 트래픽이 고른 시스템이라면 큐 길이를 스레드 풀 크기의 50% 이하로 두는 편이 보통 낫다고 말합니다. Facebook은 큐가 최근 N(예: 100ms) 동안 비지 않았으면 큐 대기 한도를 M(예: 5ms)으로 줄이는 __CoDel__ 변형과, 큐가 생기면 최신 요청부터 처리하는 __adaptive LIFO__를 함께 씁니다.",
          "이 시뮬레이션에서 240/s가 이어지는 5초 동안 goodput은 794건으로 용량(약 800건)에 가깝습니다.",
        ],
        note: {
          kind: "limit",
          text: "받은 요청은 여전히 큐에서 기다립니다. 이 시뮬레이션에서 240/s가 이어지는 동안 p90 응답 시간은 560ms까지 오릅니다. 그렇다면 큐에 넣지 않고, 한 번에 처리할 수 있는 만큼만 받으면 어떨까요? 남는 문제는 그 한도를 얼마로 정하느냐입니다.",
        },
      },
      {
        keyword: "동시 처리 한도",
        title: "지연을 보고 동시 처리 한도 찾기",
        scene: SCENES.adaptive,
        body: [
          "고정 한도는 정하기 어렵습니다. AWS는 로드 밸런서의 최대 연결 수가 너무 낮으면 늘어난 요청을 잘라 버리고, 너무 높으면 서버가 느려져 응답하지 않게 된다고 말합니다. Netflix concurrency-limits는 **Little의 법칙**(동시 처리 수 = 평균 RPS x 평균 지연)을 바탕으로, TCP 혼잡 제어처럼 지연 변화를 보고 **동시 처리 한도**를 찾습니다.",
          "Envoy __adaptive_concurrency__는 기울기 (minRTT + buffer) / sampleRTT를 0.5에서 2.0 사이로 자르고 한도에 곱한 뒤 그 제곱근을 더합니다. 한도를 넘는 요청은 큐에 넣지 않고 바로 503으로 거절합니다. 이 시뮬레이션에서 240/s가 이어지는 5초 동안 goodput은 790건이고, 한도가 자리를 잡은 뒤 p90 응답 시간은 약 100ms입니다.",
        ],
        note: {
          kind: "cost",
          text: "지연이 minRTT 근처에 머물면 한도는 max_concurrency_limit(기본 1000)까지 오릅니다. 이 시뮬레이션에서 한도가 1000인 채 부하가 몰리면, 한도가 내려오기까지 약 1.5초 동안 p90 지연이 최대 270ms까지 오릅니다. 그렇다면 이 계산의 기준인 minRTT는 어떻게 재고, 재는 동안에는 무슨 일이 생길까요?",
        },
      },
      {
        keyword: "minRTT",
        title: "minRTT를 재는 동안의 거절",
        scene: SCENES.minRtt,
        body: [
          "Envoy adaptive_concurrency는 **minRTT**를 잴 때 스스로 요청을 거절합니다. minRTT를 재는 동안 한도는 min_concurrency(기본 3)로 고정되고, request_count(기본 50)개 요청이 끝나야 원래 한도로 돌아옵니다. 이 측정은 interval마다 되풀이되므로 [jitter](jitter)로 호스트끼리 시각을 어긋나게 합니다.",
          "이 장면은 서버가 막 시작해 첫 minRTT를 재는 3초입니다. 요청은 용량 아래인 120/s인데도, 이 시뮬레이션에서 측정이 끝나는 약 1초 동안 62건이 503을 받습니다. 그 뒤 지연이 minRTT 근처에 머물러 한도가 1000까지 오릅니다. Envoy가 헬스체크로 표시한 요청은 한도와 지연 표본에서 빠집니다.",
        ],
        note: {
          kind: "cost",
          text: "거절된 클라이언트가 바로 재시도하면 부하가 다시 늡니다. Google SRE 책은 과부하일 때 일찍, 싸게 실패하라고 권합니다. 거절 응답은 보통 503이고, Envoy adaptive_concurrency는 concurrency_limit_exceeded_status로 바꿀 수 있습니다. 클라이언트에는 **재시도 예산**과 [백오프](exponential-backoff)를 둡니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Goodput",
        gloss: "The part of throughput that ends in success before the client has left.",
      },
      {
        term: "Queue timeout",
        gloss:
          "An upper limit on how long a request may wait in the queue. A request past it is dropped when it is dequeued.",
      },
      {
        term: "Concurrency limit",
        gloss:
          "An upper limit on how many requests the server works on at once. Requests over it are rejected at once instead of queued.",
      },
      {
        term: "Little's law",
        gloss: "The relation that concurrency equals average RPS times average latency.",
        slug: "littles-law",
      },
      {
        term: "minRTT",
        gloss:
          "The baseline latency Envoy adaptive_concurrency measures with the limit lowered to min_concurrency. The limit is computed against it.",
      },
      {
        term: "Retry budget",
        gloss: "An upper limit on the share of all requests that retries may take.",
        slug: "retry-budget",
      },
    ],
    chapters: [
      {
        keyword: "Goodput",
        title: "Take every request",
        scene: SCENES.none,
        body: [
          "The server has 8 workers and takes about 50 ms per request (capacity about 160/s). Normal load is 120/s, and a client leaves if it gets no answer within 1 s. In this scene the load climbs to 240/s from 2 s to 4 s and returns to 120/s at 9 s.",
          "When there is more work than resources, the server slows down, and once latency passes the client timeout, requests start failing. The server still takes requests whose clients have left from the queue and works on them. The requests that end in success before the client has left are the **goodput**. In this simulation goodput falls to 0.",
        ],
        note: {
          kind: "limit",
          text: "Work finished after the client has left is all wasted. Because of the requests left in the queue, in this simulation goodput stays 0 for 3 s after the load falls back to 120/s. The AWS Builders' Library says the worst thing to do under overload is to waste work. So what if requests that waited in the queue too long were dropped instead of served?",
        },
      },
      {
        keyword: "Queue timeout",
        title: "Drop requests that waited too long",
        scene: SCENES.queueTimeout,
        body: [
          "Amazon caps how long a request may sit in a queue, drops requests that are too old when it dequeues them, and uses a LIFO queue when the protocol allows. The server in this scene sets a **queue timeout** of 500 ms and answers 503 to a request that waited longer when it takes it from the queue.",
          "The Google SRE book says that for a system with steady traffic, a queue of at most 50% of the thread pool size is usually better. Facebook combines a __CoDel__ variant, which cuts the queue wait limit to M (such as 5 ms) when the queue hasn't been empty for the last N (such as 100 ms), with __adaptive LIFO__, which serves the newest request first once a queue forms.",
          "In this simulation goodput over the 5 s at 240/s is 794 requests, close to capacity (about 800).",
        ],
        note: {
          kind: "limit",
          text: "Accepted requests still wait in the queue. In this simulation p90 answer time reaches 560 ms while the load stays at 240/s. So what if the server took only as many requests as it can work on at once, without a queue? What remains is how to pick that limit.",
        },
      },
      {
        keyword: "Concurrency limit",
        title: "Find the concurrency limit from latency",
        scene: SCENES.adaptive,
        body: [
          "A fixed limit is hard to pick. AWS says a load balancer's max connections set too low cuts off the extra requests, and set too high lets the server slow down until it stops answering. Netflix concurrency-limits builds on **Little's law** (concurrency = average RPS x average latency) and, like TCP congestion control, finds the **concurrency limit** from changes in latency.",
          "Envoy __adaptive_concurrency__ clamps the gradient (minRTT + buffer) / sampleRTT between 0.5 and 2.0, multiplies the limit by it, then adds the square root. Requests over the limit are not queued; they get 503 at once. In this simulation goodput over the 5 s at 240/s is 790 requests, and once the limit settles, p90 answer time is about 100 ms.",
        ],
        note: {
          kind: "cost",
          text: "While latency stays near minRTT, the limit rises to max_concurrency_limit (default 1000). In this simulation, when load surges while the limit is 1000, p90 latency rises to 270 ms for about 1.5 s until the limit comes down. So how is minRTT, the baseline of this formula, measured, and what happens while it is?",
        },
      },
      {
        keyword: "minRTT",
        title: "While minRTT is measured",
        scene: SCENES.minRtt,
        body: [
          "Envoy adaptive_concurrency rejects requests on its own while it measures **minRTT**. During the measurement the limit is fixed at min_concurrency (default 3), and it returns only after request_count (default 50) requests finish. The measurement repeats every interval, so [jitter](jitter) staggers it across hosts.",
          "This scene is the first 3 s of a server that has just started and is measuring its first minRTT. The load is 120/s, under capacity, yet in this simulation 62 requests get 503 during the measurement, which takes about 1 s. Latency then stays near minRTT and the limit rises to 1000. Requests that Envoy marks as health checks are left out of the limit and the latency samples.",
        ],
        note: {
          kind: "cost",
          text: "A rejected client that retries at once brings the load back. The Google SRE book advises failing early and cheaply under overload. The rejection is usually a 503, and Envoy adaptive_concurrency can change it with concurrency_limit_exceeded_status. Give clients a **retry budget** and [backoff](exponential-backoff).",
        },
      },
    ],
  },
};
