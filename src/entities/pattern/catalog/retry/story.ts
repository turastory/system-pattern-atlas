import {
  HEALTHY,
  RetrySimulation,
  type Fault,
  type SimulationParams,
} from "@/entities/pattern/catalog/retry/simulation";
import {
  BREAKER,
  FAULTS,
  requestViews,
  type RequestView,
} from "@/entities/pattern/catalog/retry/stage";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";
import type { RetryConfig } from "@/snippets/retry/retry";

// 사실 주장의 출처: research/claims/retry.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run: the service is healthy, then from `faultFromMs` it fails as `fault` says. */
export interface RetryScene {
  readonly params: SimulationParams;
  readonly fault: Fault;
  readonly faultFromMs: number;
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
  /** Which requests the row follows: any that failed an attempt, or only such POSTs. */
  readonly follow: "failed" | "post";
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: RetryScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** The application.yml retry the thumbnail runs. */
const RETRY: RetryConfig = { maxAttempts: 3, waitDurationMs: 100, timeoutMs: 1000 };

const scene = (
  config: Partial<RetryConfig>,
  fault: Fault,
  options: Partial<Pick<SimulationParams, "postShare" | "retryPosts" | "breaker">> = {},
  runMs = 5000,
): RetryScene => ({
  params: {
    config: { ...RETRY, ...config },
    perTryTimeoutMs: 300,
    requestsPerSecond: 10,
    postShare: 0,
    retryPosts: false,
    breaker: null,
    ...options,
  },
  fault,
  faultFromMs: 500,
  runMs,
  follow: (options.postShare ?? 0) > 0 ? "post" : "failed",
});

export const SCENES = {
  noRetry: scene({ maxAttempts: 1 }, FAULTS.flaky),
  retry: scene({}, FAULTS.flaky),
  retryPosts: scene({}, FAULTS.slow, { postShare: 0.5, retryPosts: true }),
  idempotentOnly: scene({}, FAULTS.slow, { postShare: 0.5 }),
  budget: scene({ maxAttempts: 5 }, { unavailableRate: 0, timeoutRate: 0.6 }),
  breaker: scene({}, FAULTS.down, { breaker: BREAKER }, 6000),
} as const satisfies Record<string, RetryScene>;

/** Replay step, as in the thumbnail. */
const STEP_MS = 50;
/** A finished followed request stays on its row this long before another one is picked. */
const FEATURE_HOLD_MS = 1000;

const failedOnce = (view: RequestView) =>
  view.attempts.some((attempt) => attempt.outcome !== null && attempt.outcome !== "success");

/**
 * Replays `scene` from the start up to `ms` and picks the request the row follows: the oldest
 * one that failed an attempt (a POST, when the scene follows POSTs). It stays on screen until it
 * has ended and held for a moment, so the row reads as one request at a time.
 */
export function replayScene(
  { params, fault, faultFromMs, runMs, follow }: RetryScene,
  ms: number,
): { sim: RetrySimulation; featured: RequestView | null } {
  const sim = new RetrySimulation(params);
  let featuredId: number | null = null;
  const until = Math.min(ms, runMs);
  while (sim.now + STEP_MS <= until) {
    sim.advance(STEP_MS, sim.now >= faultFromMs ? fault : HEALTHY);
    const views = requestViews(sim);
    const current = views.find((view) => view.id === featuredId);
    if (current && (current.endedAt === null || sim.now - current.endedAt < FEATURE_HOLD_MS)) {
      continue;
    }
    const next = views
      .filter(
        (view) =>
          (view.endedAt === null || sim.now - view.endedAt < STEP_MS) &&
          failedOnce(view) &&
          (follow === "failed" || view.method === "POST"),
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
        term: "일시적 실패",
        gloss:
          "순간적인 연결 끊김이나 바쁜 서비스의 타임아웃처럼, 잠시 뒤 다시 보내면 성공할 때가 많은 실패입니다.",
      },
      {
        term: "maxAttempts",
        gloss:
          "첫 시도를 포함한 최대 시도 횟수입니다. Envoy num_retries처럼 재시도만 세는 설정도 있습니다.",
      },
      {
        term: "중복 처리",
        gloss: "서비스가 이미 처리한 요청을 다시 받아 한 번 더 적용하는 일입니다.",
        slug: "duplicate-processing",
      },
      {
        term: "멱등성",
        gloss: "같은 요청을 여러 번 보내도 한 번 보낸 것과 효과가 같은 성질입니다.",
      },
      {
        term: "멱등 키",
        gloss:
          "요청에 붙이는 고유 키입니다. 서버는 같은 키로 다시 온 요청에 첫 요청의 결과를 돌려줍니다.",
        slug: "idempotency-key",
      },
      {
        term: "데드라인",
        gloss: "재시도를 포함한 호출 전체에 거는 시간 상한입니다.",
        slug: "deadline-propagation",
      },
      {
        term: "서킷 브레이커",
        gloss: "실패가 쌓이면 열려서, 서비스를 부르지 않고 호출을 바로 거절합니다.",
        slug: "circuit-breaker",
      },
    ],
    chapters: [
      {
        keyword: "일시적 실패",
        title: "실패를 그대로 돌려주기",
        scene: SCENES.noRetry,
        body: [
          "호출 코드가 서비스를 부르고, 실패하면 그 실패를 그대로 돌려받습니다. 이 시뮬레이션은 초당 요청 10개를 보내고, 0.5초부터 서비스가 시도 절반에 503을 돌려줍니다.",
          "순간적인 연결 끊김, 서비스의 일시적인 응답 불가, 바쁜 서비스의 타임아웃은 **일시적 실패**입니다. 잠시 뒤 다시 보내면 성공할 때가 많습니다.",
        ],
        note: {
          kind: "limit",
          text: "다시 보내면 성공할 요청도 실패로 끝납니다. 이 시뮬레이션에서는 요청 50개 중 21개가 실패합니다. 그렇다면 실패한 시도를 잠시 뒤 다시 보내면 어떨까요?",
        },
      },
      {
        keyword: "maxAttempts",
        title: "실패한 시도를 다시 보내기",
        scene: SCENES.retry,
        body: [
          "__Retry__가 실패한 시도를 waitDuration(여기서는 100ms)만큼 기다렸다가 다시 보냅니다. **maxAttempts** 3은 첫 시도를 포함해 3번까지입니다. 이 시뮬레이션에서 실패한 요청은 50개 중 5개로 줄어듭니다.",
          "횟수 설정이 첫 시도를 포함하는지 확인합니다. Resilience4j maxAttempts(기본 3), AWS SDK max_attempts(기본 3), gRPC maxAttempts는 첫 시도를 포함합니다. Envoy num_retries(기본 1)는 재시도만 세므로, 같은 3이어도 Envoy에서는 시도가 4번입니다.",
        ],
        note: {
          kind: "cost",
          text: "서비스가 받는 시도가 늘어납니다. 이 시뮬레이션에서 요청당 시도는 약 1.7번입니다. 과부하가 원인인 실패라면 이 재시도가 부하를 더해 상황을 크게 악화시킬 수 있습니다. 재시도 간격을 늘려 가는 방법은 [지수 백오프](exponential-backoff) 항목에서 다룹니다. 그리고 지금은 어떤 요청이든 다시 보냅니다. POST까지 다시 보내면 어떻게 될까요?",
        },
      },
      {
        keyword: "중복 처리",
        title: "POST까지 다시 보내기",
        scene: SCENES.retryPosts,
        body: [
          "이번에는 요청 절반이 멱등 키 없는 POST이고, 0.5초부터 시도 30%가 시도 타임아웃(300ms)을 넘깁니다. 이 시뮬레이션에서 타임아웃 난 시도는 서비스가 이미 처리했고, 응답만 늦었습니다.",
          "POST도 GET처럼 다시 보내면, 서비스가 처리한 POST가 한 번 더 적용됩니다. 이것이 **중복 처리**입니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서는 POST 7개가 두 번 적용됩니다. 부작용이 있는 API는 멱등성을 제공하지 않으면 재시도하기에 안전하지 않습니다. 그렇다면 다시 보내도 효과가 같은 요청만 골라 다시 보내면 어떨까요?",
        },
      },
      {
        keyword: "멱등성",
        title: "멱등한 요청만 다시 보내기",
        scene: SCENES.idempotentOnly,
        body: [
          "같은 요청을 여러 번 보내도 효과가 같은 성질을 **멱등성(idempotency)**이라고 합니다. RFC 9110은 PUT, DELETE와 GET 같은 안전한 메서드를 멱등하다고 정의하고, 멱등하지 않은 요청은 자동으로 재시도하지 말라고(SHOULD NOT) 합니다.",
          "여기서는 503이나 타임아웃 난 POST를 다시 보내지 않습니다. POST는 멱등 키를 붙였거나 요청이 서버에 닿지 않았음을 알 때만 재시도합니다.",
        ],
        note: {
          kind: "cost",
          text: "POST는 일시적 실패에도 실패로 끝납니다. 이 시뮬레이션에서는 POST 7개가 그렇게 끝납니다. POST도 재시도하려면 **멱등 키**를 붙입니다. Stripe는 같은 키의 재요청에 첫 요청의 상태 코드와 본문을 돌려줍니다. 남은 문제는 실패가 오래 이어질 때 재시도가 얼마나 오래 계속되느냐입니다.",
        },
      },
      {
        keyword: "데드라인",
        title: "전체 시간에 상한 두기",
        scene: SCENES.budget,
        body: [
          "시도마다 [타임아웃](timeout)을 두고, 호출 전체에도 **데드라인**을 둡니다. 이 시뮬레이션은 시도 타임아웃 300ms, 전체 1초로 두고, 0.5초부터 시도 60%가 타임아웃 납니다. maxAttempts 5가 남아 있어도 1초가 지나면 호출이 끝납니다.",
          "gRPC 데드라인과 Envoy route timeout은 모든 시도를 포함합니다. Resilience4j 재시도 설정에는 전체 시간 키가 없습니다. Spring Boot 기본 애스펙트 순서에서 __@TimeLimiter__는 @Retry 안쪽이라 시도마다 새로 걸리고, CompletableFuture 같은 비동기 반환 타입에만 쓸 수 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "장애가 길어지면 시도마다 실패를 기다린 뒤 다시 보내고 또 실패합니다. 오래 가는 장애를 재시도하면 응답성이 떨어지고 자원을 낭비합니다. 그렇다면 실패가 이어질 때는 다시 보내기를 멈추면 어떨까요?",
        },
      },
      {
        keyword: "서킷 브레이커",
        title: "브레이커가 열리면 멈추기",
        scene: SCENES.breaker,
        body: [
          "Resilience4j Spring Boot의 기본 순서는 Retry가 **서킷 브레이커(CircuitBreaker)**를 감싸, 시도마다 브레이커를 지납니다. 실패가 쌓이면 브레이커가 열리고, 열린 브레이커는 호출을 __CallNotPermittedException__으로 거절합니다. 이 거절은 재시도하지 않도록 ignoreExceptions에 넣습니다.",
          "이 시뮬레이션에서 서비스가 0.5초부터 모든 시도에 503을 돌려주면, 서비스가 받는 시도는 브레이커가 있을 때 11번, 없을 때 167번입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Transient failure",
        gloss:
          "A failure, such as a momentary loss of connection or a timeout from a busy service, that often succeeds when sent again a moment later.",
      },
      {
        term: "maxAttempts",
        gloss:
          "The most attempts allowed, the first included. Some settings, such as Envoy's num_retries, count retries only.",
      },
      {
        term: "Duplicate processing",
        gloss: "A request the service already handled arrives again and is applied once more.",
        slug: "duplicate-processing",
      },
      {
        term: "Idempotent request",
        gloss: "A request whose effect is the same however many times it is sent.",
      },
      {
        term: "Idempotency key",
        gloss:
          "A unique key on a request. The server answers a request that comes again with the same key with the first request's result.",
        slug: "idempotency-key",
      },
      {
        term: "Deadline",
        gloss: "A time limit on the whole call, retries included.",
        slug: "deadline-propagation",
      },
      {
        term: "Circuit breaker",
        gloss:
          "Opens once failures pile up, and then rejects calls at once without calling the service.",
        slug: "circuit-breaker",
      },
    ],
    chapters: [
      {
        keyword: "Transient failure",
        title: "Return the failure as it is",
        scene: SCENES.noRetry,
        body: [
          "The calling code calls the service and gets any failure straight back. This simulation sends 10 requests per second, and from 0.5 s the service answers half of all attempts with 503.",
          "A momentary loss of connection, a service that is briefly unavailable, or a timeout from a busy service is a **transient failure**. It often succeeds when sent again a moment later.",
        ],
        note: {
          kind: "limit",
          text: "Requests that would succeed on a second try fail. In this simulation 21 of 50 requests fail. So what if a failed attempt were sent again a moment later?",
        },
      },
      {
        keyword: "maxAttempts",
        title: "Resend a failed attempt",
        scene: SCENES.retry,
        body: [
          "__Retry__ waits waitDuration (100 ms here) after a failed attempt and sends it again. **maxAttempts** 3 means up to 3 attempts, the first included. In this simulation failed requests drop to 5 of 50.",
          "Check whether a count includes the first attempt. Resilience4j maxAttempts (default 3), AWS SDK max_attempts (default 3) and gRPC maxAttempts include it. Envoy's num_retries (default 1) counts retries only, so the same 3 means 4 attempts in Envoy.",
        ],
        note: {
          kind: "cost",
          text: "The service receives more attempts. In this simulation it gets about 1.7 attempts per request. When overload caused the failure, these retries add load and can make it much worse. Growing the wait between retries is the [exponential backoff](exponential-backoff) entry. And for now every request is resent. What happens when POSTs are resent too?",
        },
      },
      {
        keyword: "Duplicate processing",
        title: "Resending POSTs too",
        scene: SCENES.retryPosts,
        body: [
          "Now half of the requests are POSTs without an idempotency key, and from 0.5 s 30% of attempts run past the 300 ms attempt timeout. In this simulation the service already applied an attempt that timed out; only its reply was late.",
          "Resending POSTs like GETs applies a POST the service already handled once more. This is **duplicate processing**.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation 7 POSTs are applied twice. An API with side effects is not safe to retry unless it provides idempotency. So what if only requests with the same effect on a resend were resent?",
        },
      },
      {
        keyword: "Idempotent request",
        title: "Resend only idempotent requests",
        scene: SCENES.idempotentOnly,
        body: [
          "A request whose effect is the same however many times it is sent is an **idempotent request**. RFC 9110 defines PUT, DELETE and the safe methods such as GET as idempotent, and says a client SHOULD NOT automatically retry a request that isn't.",
          "Here a POST that got a 503 or timed out is not resent. Retry a POST only when it carries an idempotency key or you know the request never reached the server.",
        ],
        note: {
          kind: "cost",
          text: "A POST fails even on a passing failure. In this simulation 7 POSTs end that way. **Idempotency keys** let you retry POSTs as well. Stripe answers a repeated request with the same key with the first request's status code and body. What remains is how long retries go on when failures last.",
        },
      },
      {
        keyword: "Deadline",
        title: "Cap the whole call",
        scene: SCENES.budget,
        body: [
          "Give each attempt a [timeout](timeout), and the whole call a **deadline** too. This simulation sets 300 ms per attempt and 1 s overall, and from 0.5 s 60% of attempts time out. Even with maxAttempts 5 left, the call ends once 1 s has passed.",
          "gRPC deadlines and Envoy's route timeout cover every attempt. Resilience4j retry settings have no key for the whole time. In Spring Boot's default aspect order __@TimeLimiter__ sits inside @Retry, so it restarts on every attempt, and it only works with asynchronous return types such as CompletableFuture.",
        ],
        note: {
          kind: "limit",
          text: "In a long outage every attempt waits to fail, is resent, and fails again. Retrying a long-lasting failure hurts responsiveness and wastes resources. So what if resending stopped while failures keep coming?",
        },
      },
      {
        keyword: "Circuit breaker",
        title: "Stop when the breaker opens",
        scene: SCENES.breaker,
        body: [
          "In Resilience4j's Spring Boot default order Retry wraps the **circuit breaker (CircuitBreaker)**, so every attempt passes the breaker. Once failures pile up the breaker opens, and an open breaker rejects calls with __CallNotPermittedException__. Put that exception in ignoreExceptions so it isn't retried.",
          "In this simulation, when the service answers every attempt with 503 from 0.5 s, it receives 11 attempts with the breaker and 167 without.",
        ],
      },
    ],
  },
};
