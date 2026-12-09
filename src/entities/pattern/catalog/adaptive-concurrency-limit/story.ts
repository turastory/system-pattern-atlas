import {
  ConcurrencyRun,
  GRADIENT,
  HALF_WORKERS,
  SLOWER_SERVICE,
  type LimitSpec,
  type ServerPhase,
  type SimulationParams,
} from "@/entities/pattern/catalog/adaptive-concurrency-limit/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/adaptive-concurrency-limit.tsv

/** What a scene row is called on the stage (copy.ts names each). */
export type RowLabel = "fixed" | "aimd" | "gradient" | "stale" | "probe";

export interface SceneRow {
  readonly label: RowLabel;
  readonly params: SimulationParams;
}

/** One fixed run per row, all on the same server and load. */
export interface ConcurrencyScene {
  readonly rows: readonly SceneRow[];
  readonly runMs: number;
  /** Top of the limit chart. */
  readonly limitMax: number;
  /** Top of the latency chart, ms. */
  readonly latencyMax: number;
  /** A dashed line on the latency chart for the AIMD timeout. */
  readonly timeoutMs?: number;
  /** The ending reports each row's p90 and throughput over [fromMs, toMs). */
  readonly outcome: { readonly fromMs: number; readonly toMs: number };
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: ConcurrencyScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const ARRIVAL_RPS = 800;

/**
 * The AIMD limit of the second chapter: AIMDLimit's minLimit, maxLimit and backoffRatio defaults,
 * starting at 36, with a 150 ms timeout.
 */
export const AIMD = {
  initialLimit: 36,
  minLimit: 20,
  maxLimit: 200,
  backoffRatio: 0.9,
  timeoutMs: 150,
} as const;

const row = (
  label: RowLabel,
  limit: LimitSpec,
  server: readonly ServerPhase[],
  runMs: number,
): SceneRow => ({ label, params: { limit, arrivalRps: ARRIVAL_RPS, server, runMs } });

export const SCENES = {
  fixed: {
    rows: [row("fixed", { kind: "fixed", limit: 36 }, HALF_WORKERS, 4500)],
    runMs: 4500,
    limitMax: 60,
    latencyMax: 200,
    outcome: { fromMs: 2500, toMs: 4500 },
  },
  aimd: {
    rows: [row("aimd", { kind: "aimd", config: AIMD }, HALF_WORKERS, 4500)],
    runMs: 4500,
    limitMax: 200,
    latencyMax: 450,
    timeoutMs: AIMD.timeoutMs,
    outcome: { fromMs: 2500, toMs: 4500 },
  },
  gradient: {
    rows: [row("gradient", { kind: "gradient", config: GRADIENT }, HALF_WORKERS, 4500)],
    runMs: 4500,
    limitMax: 60,
    latencyMax: 200,
    outcome: { fromMs: 2500, toMs: 4500 },
  },
  probe: {
    rows: [
      row("stale", { kind: "gradient", config: GRADIENT }, SLOWER_SERVICE, 5000),
      row(
        "probe",
        { kind: "gradient", config: { ...GRADIENT, probeInterval: 20 } },
        SLOWER_SERVICE,
        5000,
      ),
    ],
    runMs: 5000,
    limitMax: 60,
    latencyMax: 200,
    outcome: { fromMs: 3000, toMs: 4000 },
  },
} as const satisfies Record<string, ConcurrencyScene>;

/** The scene's rows as runs; every decision is made up front. */
export function sceneRuns(scene: ConcurrencyScene): ConcurrencyRun[] {
  return scene.rows.map((r) => new ConcurrencyRun(r.params));
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "동시성 한도",
        gloss:
          "한 번에 처리 중일 수 있는 요청 수의 상한입니다. 넘는 요청은 큐에 넣지 않고 바로 거절합니다.",
      },
      {
        term: "Little의 법칙",
        gloss: "안정 상태에서 동시 처리 수가 평균 처리율과 평균 지연의 곱이라는 관계입니다.",
        slug: "littles-law",
      },
      {
        term: "AIMD",
        gloss:
          "문제가 없으면 한도를 1씩 늘리고, 요청이 실패하거나 타임아웃을 넘으면 일정 비율로 줄이는 방식입니다.",
      },
      {
        term: "지연 기울기",
        gloss:
          "대기열이 없을 때의 지연(minRTT)을 지금 지연으로 나눈 값입니다. 1보다 작으면 큐가 생겼다고 보고 한도를 줄입니다.",
      },
      {
        term: "minRTT",
        gloss: "대기열 없이 처리될 때의 지연입니다. 지연 기울기를 계산하는 기준입니다.",
      },
      {
        term: "부하 차단",
        gloss: "처리 한도를 넘는 요청을 일찍 거절해 받은 요청의 응답 시간을 지키는 방식입니다.",
        slug: "load-shedding",
      },
    ],
    chapters: [
      {
        keyword: "동시성 한도",
        title: "부하 테스트로 정한 한도 두기",
        scene: SCENES.fixed,
        body: [
          "**동시성 한도**는 한 번에 처리 중일 수 있는 요청 수에 상한을 둡니다. 한도에 닿으면 새 요청을 바로 거절합니다. 초당 요청 수를 세는 [레이트 리밋](rate-limiting)과 달리, 서버가 느려지면 같은 한도에서 받는 양이 저절로 줄어듭니다.",
          "Netflix는 동시 처리 수를 **Little의 법칙**(L = λW)으로 계산한다고 설명합니다. 안정 상태의 동시 처리 수는 평균 처리 시간과 평균 처리율의 곱입니다. 이 서버는 워커 32개가 요청 하나를 50ms에 처리하므로 초당 640건, 큐 없이 32건을 처리합니다. 한도는 여기에 큐 4건을 더한 36입니다.",
          "이 시뮬레이션에서 요청은 초당 800건 옵니다. 처음 2초 동안 p90 지연은 65ms이고, 초과분 초당 160건이 거절됩니다. 2초에 워커가 16개로 줄어듭니다.",
        ],
        note: {
          kind: "limit",
          text: "워커가 줄자 한도 36은 너무 커집니다. 이 시뮬레이션에서 큐가 20건으로 늘고 p90 지연은 135ms로 두 배가 됩니다. Netflix는 성능 테스트로 정한 고정 한도가 일부 장애, 오토스케일링, 지연을 바꾸는 배포 때문에 금방 낡는다고 말합니다. 그렇다면 한도를 스스로 찾게 하면 어떨까요? TCP 혼잡 제어가 혼잡 윈도로 같은 일을 합니다.",
        },
      },
      {
        keyword: "AIMD",
        title: "타임아웃이 나면 한도 줄이기",
        scene: SCENES.aimd,
        body: [
          "Netflix concurrency-limits는 TCP 혼잡 제어 알고리즘을 빌려, 동시성 한도를 혼잡 윈도처럼 다룹니다. 가장 단순한 것이 손실 기반의 **AIMD**입니다. __AIMDLimit__은 요청이 끝날 때 처리 중인 요청이 한도의 절반 이상이면 한도를 1 늘립니다. 요청이 실패하거나 timeout(기본 5초)을 넘기면 한도에 backoffRatio(기본 0.9)를 곱합니다.",
          "이 시뮬레이션은 timeout을 150ms로 두고 AIMDLimit의 다른 기본값(최소 20, 최대 200)을 씁니다. 워커가 32개인 처음 2초 동안 한도는 20과 193 사이를 오가고, p90 지연은 180ms입니다.",
        ],
        note: {
          kind: "limit",
          text: "AIMD는 요청이 timeout을 넘긴 뒤에야 한도를 줄입니다. 그때는 이미 큐가 쌓여 있습니다. 이 시뮬레이션에서 워커가 16개로 줄어든 뒤 p90 지연은 249ms로, timeout보다 깁니다. 그렇다면 지연이 늘기 시작할 때 바로 줄이면 어떨까요?",
        },
      },
      {
        keyword: "지연 기울기",
        title: "지연이 늘면 한도 줄이기",
        scene: SCENES.gradient,
        body: [
          "지연 기반 알고리즘은 큐가 없을 때의 지연과 지금 지연을 견줍니다. Netflix는 그 비율을 **지연 기울기**(gradient = RTTnoload / RTTactual)라고 부릅니다. 1이면 큐가 없으니 한도를 늘리고, 1보다 작으면 큐가 생겼으니 줄입니다. 새 한도는 현재 한도 x gradient + queueSize이고, queueSize의 기본값은 한도의 제곱근입니다.",
          "concurrency-limits의 __GradientLimit__은 gradient를 0.5에서 1 사이로 자르고, queueSize를 최소 4로 둡니다. 같은 라이브러리의 __VegasLimit__은 이 비율로 큐 길이를 L x (1 - minRTT / sampleRtt)로 어림해, 큐가 작으면 늘리고 크면 줄입니다. 이 시뮬레이션의 GradientLimit은 100ms마다 평균 지연으로 한도를 고칩니다.",
          "GradientLimit은 rttTolerance(기본 2.0)를 minRTT에 곱해 gradient를 구하므로, 기본값에서는 지연이 minRTT의 두 배가 될 때까지 한도를 줄이지 않습니다. 이 시뮬레이션은 Netflix 블로그의 식과 같도록 rttTolerance를 1로 둡니다.",
          "이 시뮬레이션에서 워커가 32개일 때 한도는 40 근처, p90 지연은 70ms입니다. 워커가 16개로 줄면 한도가 18에서 24 사이로 내려오고 p90 지연은 86ms입니다.",
        ],
        note: {
          kind: "cost",
          text: "이 계산은 기준인 **minRTT**가 맞아야 합니다. Netflix는 최소 지연 측정이 치우치고 어긋나는 문제를 다루려고 장단기 지수 평균의 차이를 보는 Gradient2를 따로 둡니다. 그렇다면 기준 지연 자체가 바뀌면 어떻게 될까요?",
        },
      },
      {
        keyword: "minRTT",
        title: "기준 지연 다시 재기",
        scene: SCENES.probe,
        body: [
          "이 장면에서는 1초에 의존 서비스가 느려져 요청 하나가 50ms 대신 100ms 걸립니다. 이 시뮬레이션은 rttTolerance가 1이므로, minRTT를 50ms로 기억하는 한도는 gradient가 0.5에 묶여 8까지 내려갑니다. 서버는 초당 320건을 처리할 수 있지만 80건만 처리합니다.",
          "GradientLimit은 갱신 probeInterval(기본 1000)번에 난수를 더한 횟수마다 측정한 minRTT를 지우고 한도를 queueSize로 낮춘 뒤 다시 잽니다. 소스 주석은 부하가 큰 채로 다시 재면 한도가 위로 떠밀리기 때문이라고 설명합니다. 이 시뮬레이션은 probeInterval을 20창(2초)으로 둡니다. 다시 잰 뒤 처리량은 초당 314건으로 돌아오고, 한도는 29에서 47 사이를 오가며 p90 지연은 171ms까지 오릅니다.",
        ],
        note: {
          kind: "cost",
          text: "다시 재는 동안 한도가 한 자릿수로 떨어져 거절이 몰립니다. Envoy __adaptive_concurrency__도 minRTT를 잴 때 한도를 min_concurrency로 고정하므로 같은 비용을 냅니다. Envoy의 방식은 **부하 차단**에서 다룹니다. 한도는 서버마다 따로 정해지므로, 한 서버가 거절해도 다른 서버에는 여유가 있을 수 있습니다. Netflix는 클라이언트 쪽 로드 밸런싱으로 한 번 재시도하면 거의 100% 여유 있는 인스턴스에 닿는다고 말합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Concurrency limit",
        gloss:
          "A cap on how many requests can be in flight at once. Requests over it are rejected at once instead of queued.",
      },
      {
        term: "Little's law",
        gloss:
          "At steady state, the requests in flight equal the average rate times the average latency.",
        slug: "littles-law",
      },
      {
        term: "AIMD",
        gloss:
          "Raising the limit by one while nothing goes wrong, and cutting it by a ratio when a request fails or runs past a timeout.",
      },
      {
        term: "Gradient",
        gloss:
          "The latency with no queue (minRTT) divided by the latency now. Below 1, a queue has formed and the limit comes down.",
      },
      {
        term: "minRTT",
        gloss:
          "The latency of a request that met no queue, the baseline the gradient is taken from.",
      },
      {
        term: "Load shedding",
        gloss:
          "Rejecting requests over what can be processed early, so the requests taken keep their response time.",
        slug: "load-shedding",
      },
    ],
    chapters: [
      {
        keyword: "Concurrency limit",
        title: "Set the limit a load test found",
        scene: SCENES.fixed,
        body: [
          "A **concurrency limit** caps how many requests can be in flight at once. At the limit, a new request is rejected at once. Unlike [rate limiting](rate-limiting), which counts requests per second, the same limit takes in less on its own when the server slows down.",
          "Netflix describes computing concurrency with **Little's law** (L = λW). At steady state, concurrency is the average service rate times the average service time. This server has 32 workers that take 50 ms per request, so it does 640 per second and holds 32 with no queue. The limit is that plus a queue of 4: 36.",
          "In this simulation 800 requests arrive per second. For the first 2 s the p90 latency is 65 ms and the excess, 160 per second, is rejected. At 2 s the workers drop to 16.",
        ],
        note: {
          kind: "limit",
          text: "With fewer workers, a limit of 36 is too high. In this simulation the queue grows to 20 and the p90 latency doubles to 135 ms. Netflix says a fixed limit measured by performance testing goes stale quickly as partial outages, auto-scaling or code pushes change latency. So what if the limit found itself? TCP congestion control does this with the congestion window.",
        },
      },
      {
        keyword: "AIMD",
        title: "Cut the limit on timeouts",
        scene: SCENES.aimd,
        body: [
          "Netflix concurrency-limits borrows TCP congestion control algorithms and treats the concurrency limit like a congestion window. The simplest is loss-based **AIMD**. __AIMDLimit__ adds 1 to the limit when a request finishes while at least half the limit is in flight. When a request fails or runs past timeout (default 5 s), it multiplies the limit by backoffRatio (default 0.9).",
          "This simulation sets timeout to 150 ms and keeps AIMDLimit's other defaults (minimum 20, maximum 200). In the first 2 s with 32 workers the limit swings between 20 and 193, and the p90 latency is 180 ms.",
        ],
        note: {
          kind: "limit",
          text: "AIMD only cuts the limit after requests run past the timeout. By then a queue has built up. In this simulation, once the workers drop to 16, the p90 latency is 249 ms, longer than the timeout. So what if the limit came down as soon as latency starts to rise?",
        },
      },
      {
        keyword: "Gradient",
        title: "Cut the limit when latency rises",
        scene: SCENES.gradient,
        body: [
          "A delay-based algorithm compares the latency with no queue against the latency now. Netflix calls that ratio the **gradient** (gradient = RTTnoload / RTTactual). At 1 there is no queue and the limit can grow; below 1 a queue has formed and it comes down. The new limit is the current limit x gradient + queueSize, and queueSize defaults to the square root of the limit.",
          "The __GradientLimit__ of concurrency-limits keeps the gradient between 0.5 and 1 and queueSize at 4 or more. __VegasLimit__, in the same library, uses the same ratio to estimate the queue as L x (1 - minRTT / sampleRtt), growing the limit when the queue is small and shrinking it when it is large. The GradientLimit in this simulation updates the limit every 100 ms from the average latency.",
          "GradientLimit multiplies minRTT by rttTolerance (default 2.0) when it takes the gradient, so with the default it does not cut the limit until latency doubles. This simulation sets rttTolerance to 1 to match the formula in Netflix's blog post.",
          "In this simulation, with 32 workers the limit sits near 40 and the p90 latency is 70 ms. When the workers drop to 16, the limit comes down to between 18 and 24 and the p90 latency is 86 ms.",
        ],
        note: {
          kind: "cost",
          text: "This only works if the baseline, **minRTT**, is right. To deal with bias and drift in minimum latency measurements, Netflix has a separate Gradient2 that tracks the divergence between a long and a short exponential average. So what happens when the baseline itself changes?",
        },
      },
      {
        keyword: "minRTT",
        title: "Measure the baseline again",
        scene: SCENES.probe,
        body: [
          "In this scene a dependency slows down at 1 s, and a request takes 100 ms instead of 50 ms. With rttTolerance at 1 in this simulation, a limit that remembers minRTT as 50 ms has its gradient pinned at 0.5 and falls to 8. The server could process 320 per second but processes 80.",
          "After probeInterval (default 1000) updates plus a random part, GradientLimit forgets the minRTT it measured, drops the limit to queueSize and measures again. Its source comment says this keeps the limit from drifting upwards when the RTT is probed under heavy load. This simulation sets probeInterval to 20 windows (2 s). After the new measurement, throughput comes back to 314 per second, while the limit swings between 29 and 47 and the p90 latency rises to 171 ms.",
        ],
        note: {
          kind: "cost",
          text: "While it measures again, the limit drops to single digits and rejections pile up. Envoy's __adaptive_concurrency__ pins the limit to min_concurrency while it measures minRTT and pays the same cost; its approach is covered in **load shedding**. Each server finds its own limit, so one server can reject while another has room. Netflix says that with client-side load balancing, a single retry is nearly 100% successful at reaching an instance with capacity.",
        },
      },
    ],
  },
};
