import {
  CLIENT,
  HERD,
  SINGLE,
  type SimulationParams,
} from "@/entities/pattern/catalog/retry-after/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/retry-after.tsv (guide.ts와 같은 주장만 씁니다)

/** Which client and server behaviour a run shows; names the row or strip. */
export type RunKind = "none" | "same" | "jitter" | "spread";

/**
 * One fixed set of runs: "rows" draws one client per run on a timeline, "bins" draws each run's
 * twenty clients as attempts per 250 ms.
 */
export interface RetryScene {
  readonly view: "rows" | "bins";
  readonly runs: readonly { readonly kind: RunKind; readonly params: SimulationParams }[];
  /** How long the runs play before the last frame holds. */
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: RetryScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const RUNS = {
  single: {
    none: { kind: "none", params: { ...SINGLE, hint: "none" } },
    same: { kind: "same", params: { ...SINGLE, hint: "same" } },
  },
  herd: {
    same: { kind: "same", params: { ...HERD, hint: "same" } },
    jitter: {
      kind: "jitter",
      params: { ...HERD, hint: "same", client: { ...CLIENT, retryAfterJitter: 0.5 } },
    },
    spread: { kind: "spread", params: { ...HERD, hint: "spread" } },
  },
} as const satisfies Record<string, Record<string, RetryScene["runs"][number]>>;

export const SCENES = {
  backoff: { view: "rows", runs: [RUNS.single.none], runMs: 4500 },
  header: { view: "rows", runs: [RUNS.single.none, RUNS.single.same], runMs: 4500 },
  herd: { view: "bins", runs: [RUNS.herd.same], runMs: 7000 },
  jitter: { view: "bins", runs: [RUNS.herd.same, RUNS.herd.jitter], runMs: 7000 },
  spread: { view: "bins", runs: [RUNS.herd.jitter, RUNS.herd.spread], runMs: 7000 },
} as const satisfies Record<string, RetryScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "지수 백오프",
        gloss: "재시도할 때마다 기다리는 시간을 일정 배수로 늘리는 방식입니다.",
        slug: "exponential-backoff",
      },
      {
        term: "Retry-After",
        gloss:
          "서버가 다음 요청까지 기다릴 시간을 알리는 HTTP 헤더입니다. 값은 초 단위 정수나 HTTP 날짜입니다.",
      },
      {
        term: "썬더링 허드",
        gloss: "같은 순간에 오류를 받은 클라이언트들이 같은 순간에 함께 다시 몰리는 문제입니다.",
        slug: "thundering-herd",
      },
      {
        term: "지터",
        gloss: "대기 시간에 무작위 값을 섞어 클라이언트들의 재시도 시각을 흩는 방법입니다.",
        slug: "jitter",
      },
      {
        term: "재시도 시각 배정",
        gloss:
          "서버가 받을 수 있는 양에 맞춰 거절한 클라이언트마다 다른 Retry-After를 주는 방법입니다. 이 페이지에서 붙인 이름입니다.",
      },
    ],
    chapters: [
      {
        keyword: "지수 백오프",
        title: "언제 풀릴지 모른 채 다시 보내기",
        scene: SCENES.backoff,
        body: [
          "[재시도](retry)하는 클라이언트는 429나 503을 받아도 서버가 언제 다시 받을지 모릅니다. 서버가 알려 주지 않으면 **지수 백오프**로 간격을 짐작합니다. 기다리는 시간을 시도마다 두 배로 늘립니다.",
          "이 시뮬레이션의 한도는 3초에 초기화됩니다. 클라이언트는 0.25초부터 두 배씩(최대 2초) 기다리며 429를 4번 받고, 3.75초에 통과합니다. Envoy v1.36.4에 같은 base_interval(0.25s)을 주고 Retry-After를 읽지 않게 하자, 요청 하나가 업스트림에서 429를 4번 받고 0.8초에 429로 끝났습니다. Envoy는 매번 0부터 간격 사이에서 무작위로 기다리므로 이 시뮬레이션보다 빨리 시도를 소진합니다.",
        ],
        note: {
          kind: "limit",
          text: "너무 일찍 오면 거절만 늘고, 늦게 오면 기다릴 필요가 없던 시간을 잃습니다. Microsoft Graph는 스로틀링 중에도 사용량을 계속 기록하므로 바로 재시도하지 말라고 안내합니다. 그렇다면 서버가 언제 다시 오라고 알려 주면 어떨까요?",
        },
      },
      {
        keyword: "Retry-After",
        title: "기다릴 시간을 응답에 실어 보내기",
        scene: SCENES.header,
        body: [
          "**Retry-After**는 서버가 다음 요청까지 기다릴 시간을 알리는 HTTP 헤더입니다(RFC 9110). 값은 초 단위 정수(delay-seconds)나 HTTP 날짜입니다. [레이트 리밋](rate-limiting)의 429 응답은 이 헤더를 포함할 수 있고(RFC 6585), 503과 함께 보내면 서비스를 쓸 수 없을 것으로 예상하는 시간을 뜻합니다.",
          "이 시뮬레이션에서 Retry-After: 3을 받은 클라이언트는 한 번 기다리고 3초에 통과합니다. Envoy의 __rate_limited_retry_back_off__는 이 헤더를 읽어 지수 백오프 대신 씁니다. Envoy v1.36.4에서 업스트림 429 한 번 뒤 3.0초에서 4.5초 사이에 200을 받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "함께 거절당한 클라이언트가 모두 같은 값을 받으면 같은 순간에 함께 돌아옵니다. 서버가 다시 열리는 바로 그때 요청이 몰리면 어떻게 될까요?",
        },
      },
      {
        keyword: "썬더링 허드",
        title: "같은 순간에 함께 돌아오는 클라이언트",
        scene: SCENES.herd,
        body: [
          "이 시뮬레이션에서 클라이언트 20개가 장애 중에 503과 Retry-After: 3을 받습니다. 서버는 3초부터 초당 5건을 받습니다.",
          "20개가 3초에 함께 돌아와 5개만 통과하고, 나머지는 Retry-After: 1을 받아 4초에 다시 함께 돌아옵니다. 같은 순간에 오류를 받은 클라이언트가 같은 순간에 함께 다시 오는 이 문제가 **썬더링 허드**입니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 503은 50건이고, 마지막 클라이언트는 6.19초에 통과합니다. 그렇다면 클라이언트가 받은 값에 무작위 시간을 더해 흩어지면 어떨까요?",
        },
      },
      {
        keyword: "지터",
        title: "받은 값에 지터 더하기",
        scene: SCENES.jitter,
        body: [
          "Envoy v1.36.4는 Retry-After 값을 하한으로 두고 값의 1.5배 미만까지에서 무작위로 기다립니다. v1.36.4 문서에도 나오고, 소스에서는 __JitteredLowerBoundBackOffStrategy__가 이 범위를 만듭니다. 같은 값을 받은 클라이언트도 서로 다른 시각에 돌아옵니다. 이렇게 대기 시간을 흩는 방법이 **지터**입니다.",
          "이 시뮬레이션에서 같은 20개 클라이언트가 이렇게 흩어지면 503은 36건으로 줄고, 마지막 통과는 6.41초입니다.",
        ],
        note: {
          kind: "limit",
          text: "클라이언트는 서버가 초당 몇 건을 받을 수 있는지 모릅니다. 흩어지는 폭이 서버가 받을 수 있는 양과 맞지 않으면 다시 거절당합니다. 그렇다면 서버가 클라이언트마다 다른 값을 알려 주면 어떨까요?",
        },
      },
      {
        keyword: "재시도 시각 배정",
        title: "서버가 클라이언트마다 다른 시각 알려 주기",
        scene: SCENES.spread,
        body: [
          "AWS SDK의 2026년 재시도 동작은 x-amz-retry-after(밀리초) 값에 지터를 붙이지 않습니다. 서비스가 그 값에 지터를 넣어, 용량이 생길 시점을 정확히 알려 준다고 보기 때문입니다.",
          "이 시뮬레이션의 서버는 거절한 순서대로 아직 자리가 남은 가장 이른 초를 배정합니다. 이 페이지는 이 방법을 **재시도 시각 배정**이라고 부릅니다. 503은 처음 20건뿐이고, 초마다 5개씩 통과해 마지막 통과는 6.19초입니다.",
        ],
        note: {
          kind: "cost",
          text: "늦게 배정받은 클라이언트는 더 오래 기다립니다. 클라이언트도 값을 그대로 믿지 않습니다. Envoy는 rate_limited_retry_back_off의 max_interval(기본 300초)보다 긴 값을 버리고 지수 백오프로 돌아갑니다. AWS SDK는 계산한 백오프 이상, 그보다 5초 긴 값 이하로 자릅니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Exponential backoff",
        gloss: "Multiplying the wait by a fixed factor on every retry.",
        slug: "exponential-backoff",
      },
      {
        term: "Retry-After",
        gloss:
          "An HTTP header in which the server says how long to wait before the next request. The value is a number of seconds or an HTTP date.",
      },
      {
        term: "Thundering herd",
        gloss: "Clients that got an error at the same moment all coming back at the same moment.",
        slug: "thundering-herd",
      },
      {
        term: "Jitter",
        gloss: "Mixing randomness into waits so that clients' retries spread out.",
        slug: "jitter",
      },
      {
        term: "Booked retry times",
        gloss:
          "The server giving each rejected client a different Retry-After, matched to what it can take. This page's name for it.",
      },
    ],
    chapters: [
      {
        keyword: "Exponential backoff",
        title: "Retry without knowing when the limit lifts",
        scene: SCENES.backoff,
        body: [
          "A client that [retries](retry) a 429 or 503 doesn't know when the server will take requests again. Unless the server says, it guesses the gap with **exponential backoff**, doubling the wait on every attempt.",
          "In this simulation the limit resets at 3 s. The client waits from 0.25 s, doubling up to 2 s, collects four 429s and gets through at 3.75 s. With the same base_interval (0.25s) on Envoy v1.36.4 and Retry-After not read, one request got four 429s from upstream and ended in a 429 at 0.8 s. Envoy waits a random time between 0 and the interval each time, so it runs out of attempts sooner than this simulation.",
        ],
        note: {
          kind: "limit",
          text: "Coming back too early only adds rejections; coming back late wastes time that needn't have been spent waiting. Microsoft Graph asks clients not to retry immediately, because it keeps logging usage while a client is throttled. So what if the server said when to come back?",
        },
      },
      {
        keyword: "Retry-After",
        title: "Put the wait in the response",
        scene: SCENES.header,
        body: [
          "**Retry-After** is the HTTP header in which the server says how long to wait before a follow-up request (RFC 9110). Its value is a whole number of seconds (delay-seconds) or an HTTP date. A [rate limiting](rate-limiting) 429 may include it (RFC 6585), and with a 503 it says how long the service is expected to be unavailable.",
          "In this simulation the client told Retry-After: 3 waits once and gets through at 3 s. Envoy's __rate_limited_retry_back_off__ reads the header and uses it instead of exponential backoff. On Envoy v1.36.4, after one 429 from upstream, the 200 came between 3.0 and 4.5 s.",
        ],
        note: {
          kind: "limit",
          text: "If clients rejected together all get the same value, they all come back at the same moment. What happens when they arrive just as the server opens again?",
        },
      },
      {
        keyword: "Thundering herd",
        title: "Clients that come back together",
        scene: SCENES.herd,
        body: [
          "In this simulation 20 clients get a 503 with Retry-After: 3 during an outage. From 3 s the server takes 5 requests per second.",
          "All 20 come back at 3 s and 5 get through. The rest get Retry-After: 1 and come back together again at 4 s. Clients that got an error at the same moment coming back at the same moment is the **thundering herd** problem.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation there are 50 503s, and the last client gets through at 6.19 s. So what if each client added a random amount to the value it got?",
        },
      },
      {
        keyword: "Jitter",
        title: "Add jitter to the value",
        scene: SCENES.jitter,
        body: [
          "Envoy v1.36.4 takes the Retry-After value as a lower bound and waits a random time below 1.5 times it. The v1.36.4 docs say so, and the __JitteredLowerBoundBackOffStrategy__ in its source sets this range. Clients told the same value come back at different times. Spreading waits this way is **jitter**.",
          "When the same 20 clients spread out like this in this simulation, the 503s drop to 36, and the last one gets through at 6.41 s.",
        ],
        note: {
          kind: "limit",
          text: "Clients don't know how many requests per second the server can take. If the spread doesn't match that, some get rejected again. So what if the server gave each client a different value?",
        },
      },
      {
        keyword: "Booked retry times",
        title: "The server tells each client a different time",
        scene: SCENES.spread,
        body: [
          "The AWS SDKs' 2026 retry behavior applies no jitter to an x-amz-retry-after value (in milliseconds). The service is expected to jitter it, so it can say exactly when it expects to have capacity.",
          "The server in this simulation gives each rejected client, in order, the earliest second that still has room. This page calls it **booked retry times**. Only the first 20 get a 503, 5 clients get through each second, and the last one at 6.19 s.",
        ],
        note: {
          kind: "cost",
          text: "Clients booked later wait longer. Clients don't take the value on trust either. Envoy discards a value longer than rate_limited_retry_back_off's max_interval (300 s by default) and falls back to exponential backoff. The AWS SDKs clamp it to at least the computed backoff and at most 5 s more than that.",
        },
      },
    ],
  },
};
