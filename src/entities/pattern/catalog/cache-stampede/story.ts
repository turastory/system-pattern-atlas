import {
  DEFAULT_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/cache-stampede/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/cache-stampede.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run: the hot key with these params, played up to `runMs` at `speed`. */
export interface StampedeRun {
  readonly params: SimulationParams;
  readonly runMs: number;
  /** Simulated ms per real ms, so every loop lasts between about 4 and 9 s. */
  readonly speed: number;
  /** The setting the scene names in its corner. */
  readonly setting: string;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: StampedeRun;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const run = (
  runMs: number,
  speed: number,
  setting: string,
  change: Partial<SimulationParams> = {},
): StampedeRun => ({ params: { ...DEFAULT_PARAMS, ...change }, runMs, speed, setting });

const SCENES = {
  expiry: run(8_000, 1.5, "proxy_cache_lock off"),
  slow: run(22_500, 3, "recompute 1s", { recomputeMs: 1000 }),
  lock: run(4_000, 1, "proxy_cache_lock on", { proxyCacheLock: true }),
  lockTimeout: run(10_000, 1.5, "recompute 7s, lock on", {
    proxyCacheLock: true,
    recomputeMs: 7000,
  }),
  stale: run(4_000, 1, "use_stale updating", { useStaleUpdating: true }),
  xfetch: run(9_000, 1.5, "beta 1", { beta: 1 }),
} as const satisfies Record<string, StampedeRun>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "캐시 스탬피드",
        gloss: "인기 캐시 항목이 만료될 때 여러 요청이 같은 항목을 동시에 다시 만드는 현상입니다.",
      },
      {
        term: "재계산 시간",
        gloss: "값 하나를 다시 만드는 시간으로, 미스 구간의 쿼리 수는 요청률과 이 시간의 곱입니다.",
      },
      {
        term: "요청 합치기",
        gloss: "같은 키의 동시 미스를 하나로 합쳐 원본에는 한 번만 보냅니다.",
        slug: "request-coalescing",
      },
      {
        term: "proxy_cache_lock_timeout",
        gloss:
          "잠금을 기다린 요청이 이 시간이 지나면 직접 upstream으로 가고, 그 응답은 캐시하지 않습니다.",
      },
      {
        term: "만료 값 먼저 응답",
        gloss: "만료된 값을 바로 주고 뒤에서 한 번만 갱신합니다.",
        slug: "stale-while-revalidate",
      },
      {
        term: "XFetch",
        gloss: "재계산 시간을 값과 함께 저장해 두고, 만료 전에 확률로 골라 미리 다시 계산합니다.",
      },
    ],
    chapters: [
      {
        keyword: "캐시 스탬피드",
        title: "인기 키 하나의 만료",
        scene: SCENES.expiry,
        body: [
          "사용자가 nginx 캐시 뒤의 페이지 하나를 초당 200번 읽습니다. 값이 신선한 동안에는 캐시가 모두 답합니다. 이 시뮬레이션에서 값은 2초에 만료되고, 다시 계산하는 DB 쿼리는 0.5초가 걸리며, DB는 쿼리를 동시에 10개까지 실행하고 나머지는 순서대로 기다리게 합니다.",
          "만료된 순간부터 새 값이 들어올 때까지 온 요청은 모두 미스를 보고 각자 DB에 쿼리를 보냅니다. 이렇게 인기 캐시 항목이 만료될 때 여러 요청이 같은 항목을 동시에 다시 만드는 현상을 **캐시 스탬피드(cache stampede)**라고 합니다. dog-piling이라고도 부릅니다. 여러 키가 같은 시각에 만료되는 경우는 [썬더링 허드](thundering-herd)에 가깝습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 값 하나를 위해 쿼리 100개가 DB에 가고, DB는 7초까지 바쁩니다. 가장 오래 기다린 요청은 4.5초 넘게 기다립니다. 재계산이 더 오래 걸리면 어떻게 될까요?",
        },
      },
      {
        keyword: "재계산 시간",
        title: "재계산이 길수록 커지는 스탬피드",
        scene: SCENES.slow,
        body: [
          "미스를 보는 요청 수는 요청률과 **재계산 시간**에 함께 달려 있습니다. Vattani 등의 예에서 초당 10번 읽는 항목을 다시 계산하는 데 3초가 걸리면 30개 요청이 함께 다시 계산합니다. 동시 재계산은 시스템을 느리게 해 재계산마다 시간이 늘고, 그만큼 더 많은 요청이 몰립니다.",
          "캐시가 비는 순간에는 DB가 버티지 못합니다. 재시작, flush, 캐시 노드 교체가 계기입니다. Slack의 2022년 2월 장애에서는 memcached 노드가 빈 노드로 바뀌자 DB 읽기 부하가 미스 비율보다 가파르게 늘었고, 쿼리 대부분이 타임아웃 나 캐시를 채우지 못했습니다. Slack은 클라이언트 부트 요청을 [제한](rate-limiting)해 캐시를 다시 채웠습니다.",
          "이 장면은 재계산 시간을 1초로 둔 실행입니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 쿼리가 200개로 늘고, DB는 22초까지 바쁩니다. 미스를 본 요청이 모두 DB로 가는 한 이 수는 줄지 않습니다. 그렇다면 한 요청만 DB에 보내고 나머지는 그 결과를 기다리게 하면 어떨까요?",
        },
      },
      {
        keyword: "요청 합치기",
        title: "한 요청만 채우고 나머지는 기다리기",
        scene: SCENES.lock,
        body: [
          "**요청 합치기(request coalescing)**는 같은 키의 동시 미스를 하나로 합칩니다. 원본에는 한 번만 가고 나머지는 그 결과를 받습니다. nginx에서는 __proxy_cache_lock__(기본 off)이 그 설정이고, Go singleflight와 Varnish의 대기 목록도 같은 방식입니다.",
          "nginx 1.30.7에서 관찰한 결과, 빈 키로 동시 요청 20개를 보내자 lock을 켜면 upstream에 1개, 끄면 20개가 갔습니다. 이 장면은 proxy_cache_lock을 켠 실행입니다. 쿼리 1개가 0.5초 동안 돌고, 그동안 온 요청은 최대 90개가 그 결과를 기다립니다.",
        ],
        note: {
          kind: "limit",
          text: "기다리는 요청은 재계산 시간만큼 늦습니다. 잠금을 잡은 요청이 실패하면 잠금이 만료될 때까지 값이 없거나 오래된 값만 줍니다. 그렇다면 재계산이 아주 오래 걸리면 어떻게 될까요?",
        },
      },
      {
        keyword: "proxy_cache_lock_timeout",
        title: "대기 한도를 넘겨 다시 몰리는 요청",
        scene: SCENES.lockTimeout,
        body: [
          "nginx는 기다리는 요청을 무한정 두지 않습니다. **proxy_cache_lock_timeout**(기본 5초)이 지나면 요청은 upstream으로 직접 가고, 그 응답은 캐시하지 않습니다(1.7.8부터). 채우려고 보낸 요청이 __proxy_cache_lock_age__(기본 5초) 안에 끝나지 않으면 요청 하나를 더 보낼 수도 있습니다.",
          "이 장면은 proxy_cache_lock을 켜고 재계산 시간을 7초로 둔 실행입니다. 2초에 만료된 뒤 기다리던 요청이 7초부터 대기 한도를 넘겨 DB로 갑니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 9초까지 캐시하지 않는 쿼리가 399개 나갑니다. 재계산이 대기 한도보다 길면 기다리던 요청이 한꺼번에 DB로 갑니다. 요청이 아예 기다리지 않게 할 수는 없을까요?",
        },
      },
      {
        keyword: "만료 값 먼저 응답",
        title: "만료된 값을 주며 뒤에서 갱신하기",
        scene: SCENES.stale,
        body: [
          "**만료 값 먼저 응답**은 만료된 값을 바로 주고 뒤에서 한 번만 갱신합니다. nginx에서는 __proxy_cache_use_stale updating__과 proxy_cache_background_update(1.11.10)가 그 설정입니다. HTTP Cache-Control의 stale-while-revalidate와 Varnish의 grace도 만료된 응답을 정한 시간 동안 줍니다.",
          "nginx 1.30.7에서 관찰한 결과, 만료 뒤 동시 요청 20개가 15ms 안에 STALE 1개, UPDATING 19개로 답했고 upstream에는 1개만 갔습니다. 이 장면은 proxy_cache_use_stale updating을 켠 실행입니다. 갱신 쿼리 1개가 도는 0.5초 동안 요청 100개가 만료된 값을 바로 받습니다.",
        ],
        note: {
          kind: "cost",
          text: "갱신이 끝날 때까지 사용자는 만료된 값을 받습니다. 빈 캐시에는 줄 값이 없어 소용없고, 이 시뮬레이션에서 빈 캐시로 시작하면 쿼리 100개가 그대로 DB에 갑니다. 빈 캐시는 잠금이 막습니다. 그렇다면 값이 만료되기 전에 미리 갱신하면 어떨까요?",
        },
      },
      {
        keyword: "XFetch",
        title: "만료 전에 확률로 미리 갱신하기",
        scene: SCENES.xfetch,
        body: [
          "**XFetch**는 재계산 시간 Δ를 값과 함께 저장하고, 읽을 때 Time() - Δβ log(rand()) ≥ expiry이면 미리 다시 계산합니다. 논문은 β 기본값 1로도 스탬피드를 효과적으로 막는다고 적습니다. 재생성 10초 실험에서 지수 분포를 쓰면 대부분의 스탬피드 크기가 1이나 2였고 8보다 큰 것은 없었습니다.",
          "이 장면은 beta를 1로 둔 실행입니다. 미리 갱신하기로 고른 요청만 쿼리를 기다리고, 다른 요청은 캐시된 값을 받습니다.",
        ],
        note: {
          kind: "cost",
          text: "만료 전에 쿼리를 더 보냅니다. 이 시뮬레이션에서는 9초 동안 미리 갱신 쿼리가 5개 나가고, 값이 만료된 순간은 없습니다. 값마다 재계산 시간을 함께 저장해야 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Cache stampede",
        gloss:
          "When a popular cache item expires, many requests regenerate the same item at the same time.",
      },
      {
        term: "Recompute time",
        gloss:
          "How long it takes to rebuild one value; the queries in a miss window are the request rate times this time.",
      },
      {
        term: "Request coalescing",
        gloss: "Merges concurrent misses on the same key so the origin is asked only once.",
        slug: "request-coalescing",
      },
      {
        term: "proxy_cache_lock_timeout",
        gloss:
          "A request that has waited on the lock this long goes upstream itself, and that response is not cached.",
      },
      {
        term: "Serve stale",
        gloss: "Serves the expired value at once while one update runs in the background.",
        slug: "stale-while-revalidate",
      },
      {
        term: "XFetch",
        gloss:
          "Stores the recompute time with the value and, by a random draw, recomputes before expiry.",
      },
    ],
    chapters: [
      {
        keyword: "Cache stampede",
        title: "One hot key expires",
        scene: SCENES.expiry,
        body: [
          "Users read one page behind an nginx cache 200 times a second. While the value is fresh, the cache answers them all. In this simulation the value expires at 2 s, the database query that recomputes it takes 0.5 s, and the database runs up to 10 queries at once and queues the rest in order.",
          "From the moment it expires until a new value arrives, every request sees the miss and sends its own query to the database. Many requests regenerating the same popular item at the same time when it expires is a **cache stampede**. It is also called dog-piling. Many keys expiring at the same time is closer to a [thundering herd](thundering-herd).",
        ],
        note: {
          kind: "limit",
          text: "In this simulation 100 queries reach the database for one value, and it stays busy until 7 s. The longest wait is over 4.5 s. What if recomputing took longer?",
        },
      },
      {
        keyword: "Recompute time",
        title: "A slower recompute, a bigger stampede",
        scene: SCENES.slow,
        body: [
          "How many requests see the miss depends on both the request rate and the **recompute time**. In the example by Vattani et al., an item read 10 times a second that takes 3 seconds to recompute is recomputed by 30 requests. Concurrent recomputations bog the system down, each one takes longer, and more requests pile on.",
          "When the cache empties, the database can't keep up. Restarts, flushes and replaced cache nodes trigger it. In Slack's February 2022 incident, memcached nodes were replaced with empty ones, database read load grew faster than the miss rate, and most queries timed out before they could fill the cache. Slack [throttled](rate-limiting) client boot requests to refill the cache.",
          "This scene sets the recompute time to 1 s.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation the queries grow to 200 and the database stays busy until 22 s. As long as every request that sees the miss goes to the database, that number doesn't shrink. So what if only one request went to the database and the rest waited for its result?",
        },
      },
      {
        keyword: "Request coalescing",
        title: "One request fills, the rest wait",
        scene: SCENES.lock,
        body: [
          "**Request coalescing** merges concurrent misses on the same key. The origin is asked once and the others get that result. In nginx the setting is __proxy_cache_lock__ (off by default); Go singleflight and Varnish's waiting list work the same way.",
          "Observed on nginx 1.30.7: of 20 concurrent requests for a cold key, 1 reached the upstream with the lock and 20 without it. This scene runs with proxy_cache_lock on. One query runs for 0.5 s, and up to 90 requests that arrive meanwhile wait for its result.",
        ],
        note: {
          kind: "limit",
          text: "Waiting requests are late by the recompute time. If the request holding the lock fails, no value or only a stale one is served until the lock expires. And what if recomputing takes very long?",
        },
      },
      {
        keyword: "proxy_cache_lock_timeout",
        title: "Waiters past the limit pile on again",
        scene: SCENES.lockTimeout,
        body: [
          "nginx doesn't keep requests waiting forever. After **proxy_cache_lock_timeout** (5 s by default) a request goes upstream itself, and its response is not cached (since 1.7.8). If the request sent to fill the key hasn't finished within __proxy_cache_lock_age__ (5 s by default), one more may be sent.",
          "This scene runs with proxy_cache_lock on and a recompute time of 7 s. After the key expires at 2 s, the waiting requests pass the limit from 7 s on and go to the database.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation 399 uncached queries go out by 9 s. When recomputing takes longer than the wait limit, the waiting requests go to the database at once. Could requests not wait at all?",
        },
      },
      {
        keyword: "Serve stale",
        title: "Serve the expired value, update behind it",
        scene: SCENES.stale,
        body: [
          "**Serve stale** answers with the expired value at once and updates it once in the background. In nginx the settings are __proxy_cache_use_stale updating__ and proxy_cache_background_update (1.11.10). HTTP Cache-Control's stale-while-revalidate and Varnish's grace also serve an expired response for a set time.",
          "Observed on nginx 1.30.7: after expiry, 20 concurrent requests were answered within 15 ms (1 STALE, 19 UPDATING) and only 1 went upstream. This scene runs with proxy_cache_use_stale updating on. During the 0.5 s the one update query runs, 100 requests get the expired value at once.",
        ],
        note: {
          kind: "cost",
          text: "Until the update finishes, users get the expired value. An empty cache has nothing to serve, so it doesn't help there: in this simulation a cold start still sends 100 queries to the database. The lock covers an empty cache. So what if we updated the value before it expires?",
        },
      },
      {
        keyword: "XFetch",
        title: "Recompute early, by chance",
        scene: SCENES.xfetch,
        body: [
          "**XFetch** stores the recompute time Δ with the value and, on a read, recomputes early when Time() - Δβ log(rand()) ≥ expiry. The paper says the default β = 1 already prevents stampedes effectively. In its 10-second regeneration experiment with an exponential distribution, most stampedes had size 1 or 2 and none was larger than 8.",
          "This scene runs with beta 1. Only the request picked to recompute early waits for its query; the others get the cached value.",
        ],
        note: {
          kind: "cost",
          text: "It sends extra queries before expiry. In this simulation 5 early queries go out in 9 s, and the value never expires. Each value has to carry its recompute time.",
        },
      },
    ],
  },
};
