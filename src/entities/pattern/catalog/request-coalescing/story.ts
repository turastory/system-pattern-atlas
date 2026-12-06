import type { SceneId } from "@/entities/pattern/catalog/request-coalescing/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/request-coalescing.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/request-coalescing에서 한 머신의 Docker로 기록한 로컬
// 실행입니다 (Go 원본 200ms, 이 페이지의 Go Group, nginx 1.30.7).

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
        term: "캐시 스탬피드",
        gloss: "인기 항목이 비거나 만료되는 순간 많은 요청이 한꺼번에 원본으로 가는 장애입니다.",
        slug: "cache-stampede",
      },
      {
        term: "singleflight",
        gloss:
          "키마다 실행을 하나만 두고 중복 호출자에게 같은 결과를 주는 Go 패키지 golang.org/x/sync/singleflight입니다.",
      },
      {
        term: "리더",
        gloss:
          "합친 호출을 실제로 실행하는 첫 호출자입니다. 합류한 요청은 리더의 호출을 기다립니다.",
      },
      {
        term: "Forget",
        gloss:
          "singleflight가 키를 잊게 해, 이후의 호출이 앞선 호출을 기다리지 않고 함수를 다시 부르게 하는 메서드입니다.",
      },
      {
        term: "오류 공유",
        gloss: "리더의 호출이 실패하면 합류한 요청도 모두 같은 오류를 받는 성질입니다.",
      },
      {
        term: "proxy_cache_lock",
        gloss:
          "nginx에서 새 캐시 항목을 한 번에 한 요청만 원본에서 채우게 하고 나머지는 기다리게 하는 지시어입니다.",
      },
    ],
    chapters: [
      {
        keyword: "캐시 스탬피드",
        title: "같은 키 요청을 모두 원본에 보내기",
        scene: "none",
        body: [
          "같은 키를 읽는 요청이 동시에 오면, 아무 장치가 없는 서버는 요청마다 원본을 부릅니다. 캐시가 비었거나 막 만료된 순간에 요청이 몰리면 모두 원본으로 가는 **캐시 스탬피드**가 납니다. 기다리던 클라이언트가 한 사건에 함께 깨어나는 [썬더링 허드](thundering-herd)도 같은 모양입니다.",
          "이 장면은 한 머신의 Docker에서 기록한 로컬 실행입니다. Go로 만든 원본은 200ms 뒤에 답하고, 그 앞의 Go 서버가 요청을 받아 원본을 부릅니다. 위의 선은 요청 하나가 보내진 때부터 답을 받을 때까지이고, 아래 선은 원본이 처리한 호출입니다.",
          "같은 키 요청 50개를 한꺼번에 보내자 원본은 호출 50번을 처리했습니다. 가장 늦은 응답은 245ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "50개가 받은 값은 같은데 원본은 같은 일을 50번 했습니다. 진행 중인 호출이 있으면 새로 부르지 말고 그 결과를 기다리면 어떨까요?",
        },
      },
      {
        keyword: "singleflight",
        title: "진행 중인 호출에 합류하기",
        scene: "coalesce",
        body: [
          "Go의 **singleflight**는 키마다 실행을 한 번에 하나만 둡니다. 같은 키로 중복 호출이 오면 그 호출자는 원래 호출이 끝나길 기다려 같은 결과를 받습니다. CloudFront와 Fastly는 같은 일을 request collapsing이라 부릅니다.",
          "이 페이지의 Go __Group__으로 같은 50개를 보냈습니다. 원본 호출은 1번이었습니다. 첫 요청이 그 호출을 맡았고 나머지 49개는 합류했으며, 가장 늦은 응답은 213ms였습니다. Group은 결과를 저장하지 않아서, 호출이 끝난 뒤에 온 요청은 원본을 다시 부릅니다.",
        ],
        note: {
          kind: "cost",
          text: "합류한 요청은 첫 호출이 끝날 때까지 기다립니다. 그 호출이 느리면 어떻게 될까요?",
        },
      },
      {
        keyword: "리더",
        title: "느린 리더 하나를 모두 기다리기",
        scene: "slowLeader",
        body: [
          "합친 호출을 실제로 실행하는 첫 호출자를 여기서 **리더**라 부릅니다. 합류한 요청의 지연은 리더 호출의 남은 시간입니다. 리더의 호출 하나가 느리면, 그동안 온 요청이 모두 그 호출을 기다립니다.",
          "이 장면은 첫 원본 호출만 3초가 걸리게 했습니다. 요청 10개를 함께 보내고 이어서 100ms마다 하나씩 보냈습니다. 원본 호출은 1번뿐이었지만 요청 39개 중 30개가 1초 넘게 기다렸습니다. 1초에 온 요청은 새로 불렀다면 200ms면 될 응답을 2초 넘게 기다렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "호출이 오래 걸릴수록 합류하는 요청은 늘어납니다. 오래된 호출에는 새 요청을 더 받지 않으면 어떨까요?",
        },
      },
      {
        keyword: "Forget",
        title: "오래된 호출에는 합류하지 않기",
        scene: "maxAge",
        body: [
          "singleflight의 **Forget**은 키를 잊게 해, 이후의 호출이 앞선 호출을 기다리지 않고 함수를 다시 부르게 합니다. nginx의 __proxy_cache_lock_age__도 같은 쪽입니다. 새 항목을 채우러 간 요청이 정한 시간(기본 5초) 안에 끝나지 않으면 요청 하나를 더 원본에 보낼 수 있습니다.",
          "이 페이지의 Group은 MaxAge보다 오래된 호출에 새 요청을 합류시키지 않습니다. 같은 실행에 MaxAge=500ms를 주자 0.6초부터 온 요청은 새 호출을 시작하거나 그 호출에 합류해 217ms 안에 답을 받았습니다. 원본 호출은 1번에서 10번으로 늘었습니다.",
          "이미 기다리던 요청 15개는 그대로 2.5초에서 3초를 기다렸습니다. 이들의 대기는 요청마다의 마감이 끊습니다. 이 페이지의 Group은 호출자의 context가 끝나면 기다림을 멈추고, 호출은 남은 요청을 위해 계속됩니다. singleflight의 DoChan은 호출자를 막지 않고 결과를 받을 채널을 바로 돌려주므로, 호출자가 그 채널과 자기 마감을 함께 기다릴 수 있습니다.",
        ],
        note: {
          kind: "cost",
          text: "원본 호출이 다시 늘어납니다. MaxAge는 원본 보호와 지연 사이에서 고르는 값입니다. 그렇다면 리더가 실패하면 합류한 요청은 무엇을 받을까요?",
        },
      },
      {
        keyword: "오류 공유",
        title: "실패 하나를 모두 받기",
        scene: "error",
        body: [
          "singleflight에서 중복 호출자는 원래 호출과 같은 결과를 받고, 그 결과에는 오류도 들어 있습니다. 리더의 호출이 실패하면 합류한 요청도 모두 그 오류를 받습니다. 여기서는 이것을 **오류 공유**라 부릅니다.",
          "이 장면은 첫 원본 호출이 500으로 답하게 했습니다. 동시에 보낸 요청 50개는 원본 호출 1번의 실패로 모두 502를 받았습니다. 400ms에 온 요청 10개는 끝난 호출에 합류하지 않고 새 호출을 시작해 모두 성공했습니다.",
          "Fastly는 오류를 나눠 주지 않습니다. 원본 요청이 시간 초과되거나 오류가 나면 대기 중인 요청을 다음 차례로 원본에 보냅니다. 문서는 이때 인기 객체의 사용자가 여러 번의 순차 원본 요청을 기다리다 클라이언트 쪽 시간 초과를 겪을 수 있다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "여기까지의 Group은 한 프로세스 안에서만 합칩니다. 같은 서버가 여러 대면 어떻게 될까요?",
        },
      },
      {
        keyword: "proxy_cache_lock",
        title: "인스턴스 사이에서 합치기",
        scene: "nginxLock",
        body: [
          "singleflight와 이 페이지의 Group은 프로세스 메모리 안에서 진행 중인 호출을 찾습니다. 요청 48개를 Group을 쓰는 인스턴스 4개에 나눠 보내자 원본 호출은 4번이었습니다.",
          "nginx의 **proxy_cache_lock**은 새 캐시 항목을 한 번에 한 요청만 채우게 하고, 나머지는 응답이 캐시에 들어오거나 잠금이 풀릴 때까지 기다리게 합니다. 기본값은 off입니다. 네 인스턴스가 이 nginx를 거치게 하자 원본 호출은 1번이 됐습니다. 48개 중 36개는 약 0.52초를 기다렸습니다. nginx 소스에서 잠금을 기다리는 요청은 최대 500ms마다 다시 확인하기 때문입니다.",
          "기다림에는 상한이 있습니다. __proxy_cache_lock_timeout__(기본 5초)이 지나면 요청은 원본으로 가고, 그 응답은 캐시되지 않습니다. 첫 원본 호출이 3초 걸리는 실행에서 이 값을 1초로 줄이자 요청 20개 중 19개가 1초에 원본으로 가서 원본 호출이 20번이 됐습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Cache stampede",
        gloss:
          "The moment a popular entry is missing or expires, many requests go to the origin at once.",
        slug: "cache-stampede",
      },
      {
        term: "singleflight",
        gloss:
          "The Go package golang.org/x/sync/singleflight, which keeps one execution in flight per key and gives duplicate callers the same results.",
      },
      {
        term: "Leader",
        gloss: "The first caller, which runs the shared call. Callers that join wait for it.",
      },
      {
        term: "Forget",
        gloss:
          "The singleflight method that forgets a key, so later calls run the function rather than wait for an earlier call.",
      },
      {
        term: "Shared error",
        gloss: "When the leader's call fails, every caller that joined it gets the same error.",
      },
      {
        term: "proxy_cache_lock",
        gloss:
          "The nginx directive that lets one request at a time populate a new cache element from the origin while the others wait.",
      },
    ],
    chapters: [
      {
        keyword: "Cache stampede",
        title: "Send every request for a key to the origin",
        scene: "none",
        body: [
          "When requests for the same key arrive together, a server with nothing in place calls the origin for each one. If they pile up while the cache is empty or has just expired, they all reach the origin: a **cache stampede**. A [thundering herd](thundering-herd), where waiting clients wake on one event together, has the same shape.",
          "This scene is a local run recorded on one machine in Docker. A Go origin answers after 200 ms, and a Go server in front of it takes the requests and calls it. Each upper line runs from when a request was sent to when it was answered; the lower lines are the calls the origin served.",
          "Fifty requests for the same key sent at once made the origin serve 50 calls. The slowest answer took 245 ms.",
        ],
        note: {
          kind: "limit",
          text: "All 50 got the same value, yet the origin did the same work 50 times. What if a request waited for a call already in flight instead of starting its own?",
        },
      },
      {
        keyword: "singleflight",
        title: "Join the call in flight",
        scene: "coalesce",
        body: [
          "Go's **singleflight** keeps one execution in flight per key. When a duplicate comes in, that caller waits for the original to complete and receives the same results. CloudFront and Fastly call the same idea request collapsing.",
          "The same 50 requests went through this page's Go __Group__. The origin served 1 call. The first request made it, the other 49 joined, and the slowest answer took 213 ms. The Group stores no result, so a request after the call has returned calls the origin again.",
        ],
        note: {
          kind: "cost",
          text: "Joined requests wait until the first call finishes. What if that call is slow?",
        },
      },
      {
        keyword: "Leader",
        title: "Everyone waits for one slow leader",
        scene: "slowLeader",
        body: [
          "Here the first caller, which actually runs the shared call, is the **leader**. A joined request's latency is whatever is left of the leader's call. When that one call is slow, every request that arrives meanwhile waits for it.",
          "In this scene only the first origin call takes 3 s. Ten requests went out together, then one every 100 ms. The origin served a single call, yet 30 of 39 requests waited over 1 s. A request sent at 1 s waited more than 2 s for an answer a new call would have brought in 200 ms.",
        ],
        note: {
          kind: "limit",
          text: "The longer a call runs, the more requests join it. What if an old call stopped taking new ones?",
        },
      },
      {
        keyword: "Forget",
        title: "Don't join a call that is too old",
        scene: "maxAge",
        body: [
          "singleflight's **Forget** makes it forget a key, so later calls run the function rather than wait for an earlier call to complete. nginx __proxy_cache_lock_age__ goes the same way: if the request populating a new element has not completed within the set time (5 s by default), one more request may go to the origin.",
          "This page's Group adds no new callers to a call older than MaxAge. With MaxAge=500ms on the same run, requests from 0.6 s on started a new call or joined one and were answered within 217 ms. Origin calls went from 1 to 10.",
          "The 15 requests already waiting still waited 2.5 to 3 s. A per-request deadline cuts that wait. This page's Group stops waiting when the caller's context ends, while the call goes on for the rest. singleflight's DoChan returns at once with a channel that will receive the result, so a caller can wait on that channel together with its own deadline.",
        ],
        note: {
          kind: "cost",
          text: "Origin calls rise again; MaxAge trades origin protection against latency. And what do joined requests get when the leader fails?",
        },
      },
      {
        keyword: "Shared error",
        title: "One failure reaches everyone",
        scene: "error",
        body: [
          "In singleflight a duplicate caller receives the same results as the original call, and an error is part of those results. When the leader's call fails, every request that joined it gets that error too. Here that is a **shared error**.",
          "In this scene the first origin call answers 500. The 50 requests sent together all got 502 from that one failed call. The 10 requests at 400 ms did not join the finished call; they started a new one and all succeeded.",
          "Fastly does not hand the error around. When a fetch times out or errors, it sends the next queued request to the origin. Its docs say a user of a popular object may then wait for many sequential backend fetch attempts and hit a client side timeout.",
        ],
        note: {
          kind: "limit",
          text: "So far the Group coalesces only within one process. What happens with several servers?",
        },
      },
      {
        keyword: "proxy_cache_lock",
        title: "Coalesce across instances",
        scene: "nginxLock",
        body: [
          "singleflight and this page's Group look for a call in flight in process memory. Forty-eight requests spread over 4 instances, each with a Group, made 4 origin calls.",
          "nginx **proxy_cache_lock** lets one request at a time populate a new cache element, and the others wait for the response to appear in the cache or for the lock to be released. It is off by default. With the four instances going through this nginx, the origin served 1 call. Of 48 requests, 36 waited about 0.52 s, because in the nginx source a request waiting on the lock checks again at most every 500 ms.",
          "The wait has a limit. After __proxy_cache_lock_timeout__ (5 s by default) the request is passed to the origin and its response is not cached. In a run whose first origin call takes 3 s, setting it to 1 s sent 19 of 20 requests to the origin at 1 s, for 20 origin calls.",
        ],
      },
    ],
  },
};
