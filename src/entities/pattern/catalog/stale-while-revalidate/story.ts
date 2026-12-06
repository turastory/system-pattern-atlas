import type { SceneId } from "@/entities/pattern/catalog/stale-while-revalidate/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/stale-while-revalidate.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/stale-while-revalidate에서 한 머신의 Docker로 기록한 로컬
// 실행입니다 (nginx 1.30.7과 이 페이지의 Go 원본, 원본 응답 800ms).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "max-age",
        gloss:
          "응답이 신선한 기간을 초로 정하는 Cache-Control 지시어입니다. 지나면 응답은 오래된 것이 됩니다.",
      },
      {
        term: "캐시 스탬피드",
        gloss: "인기 항목이 만료되는 순간 많은 요청이 한꺼번에 원본으로 가는 장애입니다.",
        slug: "cache-stampede",
      },
      {
        term: "proxy_cache_lock",
        gloss: "nginx에서 새 캐시 항목을 채우는 요청을 한 번에 하나만 원본에 보내는 지시어입니다.",
      },
      {
        term: "stale-while-revalidate",
        gloss:
          "만료 뒤 정한 초 동안 옛 응답을 주면서 뒤에서 다시 검증하게 하는 Cache-Control 확장입니다.",
      },
      {
        term: "proxy_cache_background_update",
        gloss:
          "nginx가 옛 응답을 돌려주면서 백그라운드 서브요청으로 항목을 갱신하게 하는 지시어입니다.",
      },
      {
        term: "창",
        gloss:
          "max-age가 지난 뒤 옛 응답을 쓸 수 있는 초입니다. stale-while-revalidate 값으로 정합니다.",
      },
      {
        term: "stale-if-error",
        gloss:
          "원본에서 오류가 날 때 정한 초 동안 옛 응답으로 대신 답하게 하는 Cache-Control 확장입니다.",
      },
    ],
    chapters: [
      {
        keyword: "max-age",
        title: "만료되면 원본을 기다리기",
        scene: "plain",
        body: [
          "HTTP 캐시는 응답의 나이가 신선한 기간을 넘지 않는 동안 그 응답을 그대로 씁니다. **max-age**는 그 기간을 초로 정하고, 지나면 응답은 오래된 것이 됩니다. RFC 9111은 연결이 끊겼거나 명시적으로 허락받은 경우가 아니면 캐시가 오래된 응답을 만들어 내면 안 된다고 정합니다.",
          "이 장면은 한 머신의 Docker에서 nginx 1.30.7로 기록한 로컬 실행입니다. 원본은 800ms 뒤에 max-age=2로 답하고, 클라이언트는 250ms마다 요청을 보냈습니다. 막대 높이가 요청의 지연이고, 아래 줄은 원본이 받은 요청입니다.",
          "요청 33개 중 8개가 0.8초씩 원본을 기다렸습니다. 첫 응답이 오기 전의 요청 4개와, 사본이 만료된 뒤 새 응답이 오기 전의 요청 4개입니다. 원본은 요청 8개를 받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "만료 뒤 원본이 답하는 동안 들어온 요청은 모두 원본으로 갔습니다. 요청이 한꺼번에 몰리면 어떻게 될까요?",
        },
      },
      {
        keyword: "캐시 스탬피드",
        title: "만료 순간 몰리는 요청",
        scene: "burst",
        body: [
          "인기 항목이 만료되는 순간 요청이 몰리면 그 요청이 모두 원본으로 가는 **캐시 스탬피드**가 납니다. 이 장면은 사본을 채운 뒤 만료된 4.2초에 요청 20개를 한꺼번에 보냈습니다. 원본은 요청 21개를 받았고, 20개 모두 0.8초 넘게 기다렸습니다.",
          "nginx의 **proxy_cache_lock**은 같은 항목을 채우는 요청을 한 번에 하나만 원본에 보내고, 나머지는 기다리게 합니다. 문서는 이것을 새 캐시 항목에 적용한다고 적습니다. 같은 실행에 잠금을 켜자 만료된 항목의 요청 20개는 여전히 모두 원본으로 갔습니다. 빈 항목에 요청 20개를 보낸 실행에서는 원본 요청이 1개였고, 20개 모두 그 응답을 기다렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "잠금은 원본 요청을 줄여도 기다림은 줄이지 못합니다. 만료된 사본이라도 바로 주고, 원본에는 뒤에서 한 번만 물으면 어떨까요? 이 방식이 **stale-while-revalidate**입니다.",
        },
      },
      {
        keyword: "stale-while-revalidate",
        title: "옛 값으로 먼저 답하고 뒤에서 갱신하기",
        scene: "swr",
        body: [
          "**stale-while-revalidate**는 RFC 5861이 정의한 Cache-Control 확장입니다. 응답이 오래된 뒤에도 정한 초만큼 캐시가 그 응답을 줄 수 있고, 그동안 막지 않고 다시 검증해야 합니다. RFC는 이렇게 네트워크와 서버의 지연을 클라이언트에게서 숨긴다고 설명합니다.",
          "같은 일정으로 원본만 max-age=2, stale-while-revalidate=4로 바꿨습니다. 0.8초를 기다린 요청은 첫 응답 전의 4개뿐이었습니다. 만료 뒤 요청은 옛 응답을 바로 받았고, 원본에는 갱신 요청이 하나씩 갔습니다.",
        ],
        note: {
          kind: "cost",
          text: "창 안에서는 옛 응답이 나갑니다. 갱신을 부른 요청과 그 뒤 0.8초 동안의 요청은 갱신 전 버전을 받았습니다. 요청 20개가 한꺼번에 와도 갱신은 한 번일까요?",
        },
      },
      {
        keyword: "proxy_cache_background_update",
        title: "몰린 요청도 한 번만 갱신하기",
        scene: "swrBurst",
        body: [
          "nginx는 1.11.10부터 원본 응답의 stale-while-revalidate를 읽습니다. **proxy_cache_background_update**를 켜면 옛 응답을 돌려주면서 백그라운드 서브요청으로 항목을 갱신하고, 갱신 중인 항목은 다른 요청에도 옛 응답으로 답합니다.",
          "만료 뒤 4.2초에 요청 20개를 한꺼번에 보냈습니다. 20개 모두 30ms 안에 옛 응답을 받았고, 원본은 처음 채울 때를 빼면 갱신 요청 1개만 받았습니다.",
          "nginx에는 대가가 하나 있습니다. nginx 개발자는 백그라운드 갱신이 끝날 때까지 같은 HTTP/1.x 연결의 다음 요청을 받지 않는 것이 의도된 동작이라고 답했습니다. keep-alive 연결을 다시 쓴 실행에서 요청 2개가 약 0.56초씩 기다렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "옛 응답은 창 안에서만 쓸 수 있습니다. 창이 지난 뒤에 요청이 오면 어떻게 될까요?",
        },
      },
      {
        keyword: "창",
        title: "창이 지나면 다시 기다리기",
        scene: "pastWindow",
        body: [
          "stale-while-revalidate의 **창**은 max-age가 지난 뒤 옛 응답을 쓸 수 있는 초입니다. web.dev는 max-age=1, stale-while-revalidate=59 예에서 60초가 지난 요청은 옛 응답을 쓰지 않고 네트워크 응답을 기다린다고 설명합니다. Fastly도 창이 지나면 이 방식으로 옛 객체를 주지 않습니다.",
          "이 장면은 첫 요청 뒤 8초에 다시 요청했습니다. max-age 2초와 창 4초를 넘긴 요청은 809ms 동안 원본을 기다렸습니다.",
          "캐시가 항목을 지우면 창 안이라도 줄 옛 응답이 없습니다. nginx는 inactive 동안 읽히지 않은 항목을 신선도와 무관하게 지우고, max_size를 넘으면 가장 오래 안 쓴 항목부터 지웁니다. 이 규칙은 [캐시 축출 정책](cache-eviction)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "창은 원본이 살아 있어 갱신이 성공한다고 가정합니다. 원본이 실패하면 옛 응답으로 버틸 수 있을까요?",
        },
      },
      {
        keyword: "stale-if-error",
        title: "원본이 실패하면 옛 값으로 답하기",
        scene: "staleIfError",
        body: [
          "RFC 5861의 **stale-if-error**는 원본에서 오류가 날 때 정한 초 동안 오래된 응답으로 대신 답하게 합니다. 그 기간이 지나면 캐시는 오류를 그대로 전해야 합니다.",
          "이 장면은 원본이 max-age=2, stale-if-error=30으로 답하다가 1초부터 연결을 응답 없이 끊었습니다. 요청 25개 중 오류는 0개였고, 만료 뒤의 요청은 모두 옛 응답을 받았습니다. stale-if-error 없이 같은 장애를 낸 실행에서는 502가 9번 나갔습니다.",
          "지연은 숨기지 못합니다. 만료 뒤의 요청은 옛 응답을 받기까지 0.8초에서 1.6초를 기다렸습니다. RFC 5861은 500 응답도 오류로 보지만, nginx 1.30.7 소스에서 헤더의 stale-if-error는 연결 오류나 타임아웃처럼 다음 서버로 넘기는 경로에서만 쓰입니다. 이 설정처럼 원본 서버가 하나면 원본이 보낸 500 같은 상태 코드에는 proxy_cache_use_stale 지시어의 파라미터만 적용됩니다. 원본이 500으로 답한 실행에서는 500이 6번 나갔습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "max-age",
        gloss:
          "The Cache-Control directive that sets how many seconds a response stays fresh; after that it is stale.",
      },
      {
        term: "Cache stampede",
        gloss: "The moment a popular entry expires, many requests go to the origin at once.",
        slug: "cache-stampede",
      },
      {
        term: "proxy_cache_lock",
        gloss:
          "The nginx directive that lets one request at a time populate a new cache element from the origin.",
      },
      {
        term: "Stale-while-revalidate",
        gloss:
          "The Cache-Control extension that lets a cache serve a stale response for some seconds while it revalidates in the background.",
      },
      {
        term: "proxy_cache_background_update",
        gloss:
          "The nginx directive that updates an expired item with a background subrequest while the stale response is returned.",
      },
      {
        term: "Window",
        gloss:
          "The seconds after max-age during which a stale response may be used, set by stale-while-revalidate.",
      },
      {
        term: "Stale-if-error",
        gloss:
          "The Cache-Control extension that lets a cache answer with a stale response for some seconds when the origin errors.",
      },
    ],
    chapters: [
      {
        keyword: "max-age",
        title: "Wait for the origin when the copy expires",
        scene: "plain",
        body: [
          "An HTTP cache reuses a response while its age has not exceeded its freshness lifetime. **max-age** sets that lifetime in seconds; after it, the response is stale. RFC 9111 says a cache must not generate a stale response unless it is disconnected or explicitly permitted.",
          "This scene is a local run recorded on one machine with nginx 1.30.7 in Docker. The origin answers after 800 ms with max-age=2, and the client sent a request every 250 ms. Each bar's height is a request's latency; the line below shows the requests the origin received.",
          "Of 33 requests, 8 waited 0.8 s for the origin: 4 before the first answer arrived, and 4 after the copy expired, before the new answer came back. The origin received 8 requests.",
        ],
        note: {
          kind: "limit",
          text: "Every request that came in while the origin was answering after expiry went to the origin. What happens when requests arrive all at once?",
        },
      },
      {
        keyword: "Cache stampede",
        title: "Requests pile up at expiry",
        scene: "burst",
        body: [
          "When requests pile onto a popular entry the moment it expires, all of them go to the origin: a **cache stampede**. This scene filled the copy and sent 20 requests at once at 4.2 s, after it expired. The origin received 21 requests, and all 20 waited over 0.8 s.",
          "nginx **proxy_cache_lock** passes one request at a time to the origin to populate an element and makes the rest wait. The docs say it applies to a new cache element. With the lock on, the 20 requests for the expired element still all went to the origin. In a run sending 20 requests to an empty element, the origin got 1 request and all 20 waited for its answer.",
        ],
        note: {
          kind: "limit",
          text: "The lock cuts origin requests but not the waiting. What if the cache answered with the expired copy right away and asked the origin once, in the background? That is **stale-while-revalidate**.",
        },
      },
      {
        keyword: "Stale-while-revalidate",
        title: "Answer with the stale copy, refresh behind it",
        scene: "swr",
        body: [
          "**Stale-while-revalidate** is a Cache-Control extension defined in RFC 5861. A cache may keep serving a response for the given number of seconds after it becomes stale, and should revalidate it meanwhile without blocking. The RFC says this hides latency, both in the network and on the server, from clients.",
          "Same schedule, with the origin now sending max-age=2, stale-while-revalidate=4. Only the 4 requests before the first answer waited 0.8 s. After expiry, requests got the stale response at once, and one refresh request went to the origin each time.",
        ],
        note: {
          kind: "cost",
          text: "Within the window, stale responses go out. The request that triggered the refresh and those in the next 0.8 s got the version from before it. Is it still one refresh when 20 requests arrive at once?",
        },
      },
      {
        keyword: "proxy_cache_background_update",
        title: "One refresh for a burst",
        scene: "swrBurst",
        body: [
          "nginx reads stale-while-revalidate from the origin's response since 1.11.10. With **proxy_cache_background_update** on, it returns the stale response while a background subrequest updates the item, and other requests for an item being updated also get the stale response.",
          "Twenty requests went out at once at 4.2 s, after expiry. All 20 got the stale response within 30 ms, and apart from the first fill the origin received a single refresh request.",
          "nginx has one cost here. An nginx developer answered that holding further requests on the same HTTP/1.x connection until the background update finishes is expected behavior. In a run reusing keep-alive connections, 2 requests waited about 0.56 s each.",
        ],
        note: {
          kind: "limit",
          text: "A stale response is usable only within the window. What happens when a request arrives after it?",
        },
      },
      {
        keyword: "Window",
        title: "Past the window, wait again",
        scene: "pastWindow",
        body: [
          "The stale-while-revalidate **window** is the number of seconds after max-age during which the stale response may be used. In web.dev's max-age=1, stale-while-revalidate=59 example, a request more than 60 seconds later does not use the stale response and waits for the network. Fastly likewise stops serving the stale object this way once the window has passed.",
          "This scene requested again 8 s after the first request. Past max-age 2 s and the 4 s window, the request waited 809 ms for the origin.",
          "If the cache drops the entry, there is no stale response to give even within the window. nginx removes entries not read for the inactive time regardless of their freshness, and past max_size removes the least recently used ones. That rule is covered in [Cache Eviction Policy](cache-eviction).",
        ],
        note: {
          kind: "limit",
          text: "The window assumes the origin is up and the refresh succeeds. Can a stale response cover for an origin that fails?",
        },
      },
      {
        keyword: "Stale-if-error",
        title: "Answer with the stale copy when the origin fails",
        scene: "staleIfError",
        body: [
          "RFC 5861 **stale-if-error** lets a cache answer with a stale response for the given number of seconds when the origin errors. Once that time has passed, the cache must pass the error through.",
          "In this scene the origin answered with max-age=2, stale-if-error=30, then from 1 s dropped connections without answering. Of 25 requests none got an error, and every request after expiry got the stale response. The same outage without stale-if-error sent 9 responses of 502.",
          "It does not hide latency. Requests after expiry waited 0.8 to 1.6 s for the stale response. RFC 5861 counts a 500 response as an error too, but in the nginx 1.30.7 source the header's stale-if-error is used only on the path that would pass the request to the next server, such as connection errors and timeouts. With a single origin server, as here, status codes the origin sends, like 500, follow only the proxy_cache_use_stale parameters. In a run where the origin answered 500, 6 responses of 500 went out.",
        ],
      },
    ],
  },
};
