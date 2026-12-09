import {
  HEALTHY,
  TimeoutSimulation,
  type SimulationParams,
} from "@/entities/pattern/catalog/timeout/simulation";
import {
  FAULTS,
  requestViews,
  type FaultId,
  type RequestView,
} from "@/entities/pattern/catalog/timeout/stage";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";
import type { TimeoutConfig } from "@/snippets/timeout/timeouts";

// 사실 주장의 출처: research/claims/timeout.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run: the service is healthy, then from `faultFromMs` it fails as `fault` says. */
export interface TimeoutScene {
  readonly params: SimulationParams;
  readonly fault: FaultId;
  readonly faultFromMs: number;
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: TimeoutScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** The envoy.yaml budget the thumbnail runs. */
const ENVOY: TimeoutConfig = {
  connectTimeoutMs: 250,
  timeoutMs: 800,
  perTryTimeoutMs: 300,
  numRetries: 2,
  baseIntervalMs: 25,
  maxIntervalMs: 250,
};

const scene = (
  config: Partial<TimeoutConfig>,
  fault: FaultId,
  faultFromMs: number,
  runMs: number,
): TimeoutScene => ({
  params: {
    config: { ...ENVOY, ...config },
    requestsPerSecond: 10,
    workers: 10,
    medianLatencyMs: 60,
  },
  fault,
  faultFromMs,
  runMs,
});

const SCENES = {
  noTimeout: scene({ timeoutMs: 0, perTryTimeoutMs: 0 }, "hang", 1000, 4000),
  routeOnly: scene({ perTryTimeoutMs: 0 }, "partial", 500, 5000),
  perTry: scene({}, "partial", 500, 5000),
  tooShort: scene({ perTryTimeoutMs: 100 }, "healthy", 0, 4000),
  connect: scene({ connectTimeoutMs: 200 }, "unreachable", 1000, 4000),
} as const satisfies Record<string, TimeoutScene>;

/** Replay step, as in the thumbnail. */
const STEP_MS = 50;
/** A finished featured request stays on its row this long before another one is picked. */
const FEATURE_HOLD_MS = 1000;
/** A request that has waited this long, or retried, is worth following. */
const NOTICE_MS = 150;

/**
 * Replays `scene` from the start up to `ms` and picks the request the scene follows: the oldest
 * one in flight that has waited a while or retried. It stays on screen until it has ended and
 * held for a moment, so the row reads as one request at a time.
 */
export function replayScene(
  { params, fault, faultFromMs, runMs }: TimeoutScene,
  ms: number,
): { sim: TimeoutSimulation; featured: RequestView | null } {
  const sim = new TimeoutSimulation(params);
  let featuredId: number | null = null;
  const until = Math.min(ms, runMs);
  while (sim.now + STEP_MS <= until) {
    sim.advance(STEP_MS, sim.now >= faultFromMs ? FAULTS[fault] : HEALTHY);
    const views = requestViews(sim);
    const current = views.find((view) => view.id === featuredId);
    if (current && (current.endedAt === null || sim.now - current.endedAt < FEATURE_HOLD_MS)) {
      continue;
    }
    const next = views
      .filter(
        (view) =>
          view.endedAt === null && (sim.now - view.startedAt >= NOTICE_MS || view.log.length > 1),
      )
      .sort((a, b) => a.startedAt - b.startedAt)[0];
    if (next) featuredId = next.id;
  }
  const featured = requestViews(sim).find((view) => view.id === featuredId) ?? null;
  return { sim, featured };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "자원 고갈",
        gloss:
          "응답을 기다리는 호출이 워커나 연결을 잡고 있어 새 요청을 받을 자원이 바닥나는 상태입니다.",
      },
      {
        term: "route timeout",
        gloss: "Envoy에서 요청 하나가 재시도와 백오프를 포함해 쓸 수 있는 전체 시간입니다.",
      },
      {
        term: "per_try_timeout",
        gloss:
          "Envoy에서 시도 하나가 응답을 기다리는 시간입니다. 끊긴 시도는 재시도될 수 있습니다.",
      },
      {
        term: "멱등 키",
        gloss: "요청에 붙이는 고유 키입니다. 서버는 같은 키로 다시 온 요청을 한 번만 처리합니다.",
        slug: "idempotency-key",
      },
      {
        term: "지연 백분위",
        gloss:
          "응답 시간을 줄 세운 순위 값입니다. p99.9는 응답 1000개 중 999개가 이 시간 안에 끝난다는 뜻입니다.",
        slug: "percentiles",
      },
      {
        term: "connect_timeout",
        gloss: "Envoy cluster에서 TCP 연결과 upstream TLS 핸드셰이크만 재는 타임아웃입니다.",
      },
    ],
    chapters: [
      {
        keyword: "자원 고갈",
        title: "타임아웃 없이 기다리기",
        scene: SCENES.noTimeout,
        body: [
          "클라이언트는 __Envoy__를 거쳐 서비스를 부르고, 응답이 올 때까지 워커 하나를 잡고 기다립니다. 이 시뮬레이션의 클라이언트는 워커 10개로 초당 요청 10개를 보냅니다.",
          "1초부터 서비스가 연결은 받고 응답하지 않습니다. timeout과 per_try_timeout을 모두 끄면 응답을 기다리는 요청은 끝나지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "멈춘 요청마다 워커가 하나씩 묶여 **자원 고갈**이 일어납니다. 이 시뮬레이션에서는 장애 1초 만에 워커 10개가 다 차고, 그 뒤로 오는 요청은 거절됩니다. 그렇다면 요청 하나가 기다릴 수 있는 시간에 상한을 두면 어떨까요?",
        },
      },
      {
        keyword: "route timeout",
        title: "요청 전체에 상한 두기",
        scene: SCENES.routeOnly,
        body: [
          "Envoy **route timeout**은 요청 하나에 쓰는 전체 시간입니다. 기본값은 15초이고 0이면 꺼집니다. 이 시뮬레이션은 800ms로 두고, 서비스는 시도 30%에 응답하지 않습니다.",
          "응답 없는 요청은 800ms에 504로 끝나고 워커를 돌려받습니다. route timeout이 지나면 Envoy는 더 재시도하지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "per_try_timeout을 비워 두면 첫 시도가 route timeout을 다 씁니다. num_retries가 남아 있어도 타임아웃 난 요청은 재시도되지 않습니다. 그렇다면 시도 하나마다 따로 상한을 두면 어떨까요?",
        },
      },
      {
        keyword: "per_try_timeout",
        title: "시도마다 끊고 다시 보내기",
        scene: SCENES.perTry,
        body: [
          "**per_try_timeout**은 시도 하나가 응답을 기다리는 시간입니다. 이 시뮬레이션은 300ms로 둡니다. 응답 없는 시도는 300ms에 끊기고, 짧은 백오프 뒤 [재시도](retry)가 나갑니다.",
          "이 타이머는 연결이 준비된 뒤 시작하고, 응답이 downstream으로 나가기 시작하면 더 적용되지 않습니다. route timeout은 모든 재시도와 백오프를 포함합니다. per_try_timeout이 route timeout 이상이면 Envoy는 per_try_timeout을 무시합니다.",
        ],
        note: {
          kind: "cost",
          text: "타임아웃은 기다림만 멈추고 서비스의 작업은 멈추지 않습니다. 서비스가 이미 처리한 쓰기를 다시 보내면 두 번 반영될 수 있습니다. Stripe 클라이언트는 재시도에 **멱등 키**를 붙입니다. Envoy에서 보내기 전 실패만 재시도하려면 __retry_on__에 reset 대신 reset-before-request를 씁니다. 남은 질문은 per_try_timeout을 얼마로 둘지입니다.",
        },
      },
      {
        keyword: "지연 백분위",
        title: "값은 지연 분포에서 고르기",
        scene: SCENES.tooShort,
        body: [
          "per_try_timeout이 정상 응답보다 짧으면 정상 응답도 끊깁니다. 이 시뮬레이션은 서비스가 정상인데 per_try_timeout을 100ms로 둡니다. 이 시뮬레이션에서 응답 시간 중앙값은 약 60ms이지만 p99.9는 약 240ms라서, 느린 응답이 끊기고 재시도됩니다.",
          "Amazon은 허용할 거짓 타임아웃 비율(예: 0.1%)을 먼저 정하고, 그에 맞는 하위 서비스 **지연 백분위(p99.9)**를 타임아웃으로 씁니다. 너무 길면 타임아웃이 쓸모없어지고, 너무 짧으면 재시도가 늘어 백엔드 트래픽과 지연이 커집니다.",
        ],
        note: {
          kind: "limit",
          text: "per_try_timeout은 연결이 준비된 뒤에야 시작합니다. 연결이 되지 않는 서비스 앞에서는 이 타이머가 돌지 않습니다. 그렇다면 연결에는 따로 타이머가 필요합니다.",
        },
      },
      {
        keyword: "connect_timeout",
        title: "연결은 따로 재기",
        scene: SCENES.connect,
        body: [
          "Envoy cluster **connect_timeout**은 TCP 연결과 upstream [TLS 핸드셰이크](tls-handshake)만 잽니다. 기본값은 5초이고, 이 시뮬레이션은 200ms로 둡니다(아래 코드 예시의 envoy.yaml은 250ms). 1초부터 서비스에 연결이 되지 않으면 시도마다 200ms에 포기하고 재시도합니다.",
          "재시도를 다 쓰면 Envoy는 연결 실패를 503, 시도 타임아웃을 504로 끝냅니다.",
          "Go __net/http__에서는 net.Dialer.Timeout과 Transport.TLSHandshakeTimeout이 새 연결에만 걸리고, Client.Timeout은 연결, 리다이렉트, 본문 읽기까지 전부 잽니다. DNS나 TLS 핸드셰이크를 재지 않는 구현도 있으니, 타임아웃이 어느 구간을 재는지 확인합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Resource exhaustion",
        gloss:
          "Calls waiting for replies hold the workers or connections, so none are left for new requests.",
      },
      {
        term: "Route timeout",
        gloss: "In Envoy, the whole time one request may take, retries and backoff included.",
      },
      {
        term: "per_try_timeout",
        gloss: "In Envoy, how long one attempt waits for its reply. A cut attempt can be retried.",
      },
      {
        term: "Idempotency key",
        gloss:
          "A unique key on a request. The server handles a request that comes again with the same key only once.",
        slug: "idempotency-key",
      },
      {
        term: "Latency percentile",
        gloss:
          "A rank in the sorted reply times. The p99.9 is the time 999 of 1000 replies finish within.",
        slug: "percentiles",
      },
      {
        term: "connect_timeout",
        gloss:
          "The Envoy cluster timeout that covers only the TCP connection and the upstream TLS handshake.",
      },
    ],
    chapters: [
      {
        keyword: "Resource exhaustion",
        title: "Waiting without a timeout",
        scene: SCENES.noTimeout,
        body: [
          "The client calls the service through __Envoy__ and holds a worker until the reply comes. In this simulation the client sends 10 requests per second from 10 workers.",
          "From 1 s on, the service accepts connections but never answers. With timeout and per_try_timeout both off, a request waiting for a reply never ends.",
        ],
        note: {
          kind: "limit",
          text: "Every stuck request holds a worker, which ends in **resource exhaustion**. In this simulation all 10 workers are taken 1 s into the outage, and requests after that are rejected. So what if one request could wait only so long?",
        },
      },
      {
        keyword: "Route timeout",
        title: "Cap the whole request",
        scene: SCENES.routeOnly,
        body: [
          "Envoy's **route timeout** is the whole time one request may take. It defaults to 15 s, and 0 turns it off. This simulation sets 800 ms, and the service doesn't answer 30% of attempts.",
          "A request with no answer ends with 504 at 800 ms and gives its worker back. Once the route timeout fires, Envoy doesn't retry.",
        ],
        note: {
          kind: "limit",
          text: "With per_try_timeout unset, the first attempt uses the whole route timeout. A request that timed out is not retried, even with num_retries left. So what if each attempt had its own cap?",
        },
      },
      {
        keyword: "per_try_timeout",
        title: "Cut each attempt and resend",
        scene: SCENES.perTry,
        body: [
          "**per_try_timeout** is how long one attempt waits for its reply. This simulation sets 300 ms. An attempt with no answer is cut at 300 ms, and a [retry](retry) goes out after a short backoff.",
          "The timer starts once a connection is ready, and stops applying once any part of the response is sent downstream. The route timeout covers every retry and backoff. Envoy ignores a per_try_timeout that is not shorter than the route timeout.",
        ],
        note: {
          kind: "cost",
          text: "A timeout stops the waiting, not the work on the service. Resending a write the service already applied can apply it twice. **Idempotency keys** prevent this: Stripe's client adds one to retries. To retry in Envoy only attempts that failed before sending, use reset-before-request in __retry_on__ instead of reset. What remains is how long per_try_timeout should be.",
        },
      },
      {
        keyword: "Latency percentile",
        title: "Pick the value from the latency distribution",
        scene: SCENES.tooShort,
        body: [
          "A per_try_timeout shorter than healthy replies cuts healthy replies too. This simulation keeps the service healthy and sets per_try_timeout to 100 ms. In this simulation the median reply takes about 60 ms but the p99.9 about 240 ms, so slow replies are cut and retried.",
          "Amazon first picks an acceptable false-timeout rate (such as 0.1%) and uses the matching downstream **latency percentile (p99.9)** as the timeout. Too long, and the timeout loses its use; too short, and retries raise backend traffic and latency.",
        ],
        note: {
          kind: "limit",
          text: "per_try_timeout starts only once a connection is ready. Against a service you can't connect to, this timer never runs. So connecting needs a timer of its own.",
        },
      },
      {
        keyword: "connect_timeout",
        title: "Time the connection separately",
        scene: SCENES.connect,
        body: [
          "Envoy's cluster **connect_timeout** covers only the TCP connection and the upstream [TLS handshake](tls-handshake). It defaults to 5 s; this simulation sets 200 ms (the envoy.yaml in the code example below sets 250 ms). When the service can't be reached from 1 s on, each attempt gives up at 200 ms and is retried.",
          "With no retry left, Envoy ends a connect failure with 503 and a per-try timeout with 504.",
          "In Go's __net/http__, net.Dialer.Timeout and Transport.TLSHandshakeTimeout apply to new connections only, while Client.Timeout covers connecting, redirects and reading the body. Some implementations leave DNS or the TLS handshake untimed, so check which span a timeout covers.",
        ],
      },
    ],
  },
};
