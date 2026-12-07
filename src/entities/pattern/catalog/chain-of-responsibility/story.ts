import type { SceneId } from "@/entities/pattern/catalog/chain-of-responsibility/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/chain-of-responsibility.tsv
// 기록한 실행: research/verify/chain-of-responsibility/run.sh (results.tsv, recordedRuns.ts)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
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
        term: "책임 연쇄",
        gloss:
          "요청을 처리할 기회를 여러 객체에 주고, 그 객체들을 사슬로 엮어 누군가 처리할 때까지 요청을 넘기는 행위 패턴입니다.",
      },
      {
        term: "암묵적 수신자",
        gloss:
          "요청을 보낸 쪽이 누가 처리할지 모르는 상태입니다. 보낸 쪽은 사슬의 첫 처리자만 압니다.",
      },
      {
        term: "미들웨어",
        gloss:
          "Express에서 요청과 응답 사이에 차례로 실행되는 함수입니다. 응답을 끝내거나 next()로 다음 함수에 넘깁니다.",
      },
      {
        term: "레이트 리밋",
        gloss: "정해진 시간 동안 받을 요청 수를 제한하는 기법입니다.",
        slug: "rate-limiting",
      },
      {
        term: "데코레이터",
        gloss:
          "객체를 같은 인터페이스의 객체로 감싸 책임을 더하는 구조 패턴입니다. 감싼 객체는 요청을 안쪽 객체로 넘깁니다.",
        slug: "decorator",
      },
      {
        term: "route",
        gloss:
          "Caddyfile에서 안에 쓴 HTTP 처리자 지시어를 다시 정렬하지 않고 쓴 순서대로 사슬에 넣는 지시어입니다.",
      },
    ],
    chapters: [
      {
        keyword: "직접 호출",
        title: "엔드포인트마다 검사를 직접 부르기",
        scene: "direct",
        body: [
          "HTTP 서버의 엔드포인트 4개(orders, users, reports, coupons)가 모두 인증과 요청 수 제한을 거쳐야 합니다. 가장 단순한 방법은 엔드포인트 함수마다 맨 앞에서 두 검사를 차례로 부르는 것입니다.",
          "이 항목의 Go lab은 이 방식에 IP 차단 검사를 더했습니다. 선언 단위로 비교하자 엔드포인트 함수 4개가 모두 바뀌었고, 16줄이 늘었습니다. 검사의 종류와 순서를 엔드포인트마다 따로 알고 있기 때문입니다.",
        ],
        note: {
          kind: "limit",
          text: "검사가 늘 때마다 모든 엔드포인트를 고쳐야 합니다. 그렇다면 요청을 처리자 목록에 넘기고, 각 처리자가 답하거나 다음으로 넘기게 하면 어떨까요?",
        },
      },
      {
        keyword: "책임 연쇄",
        title: "요청을 처리자 사슬에 흘려보내기",
        scene: "chain",
        body: [
          "GoF는 **책임 연쇄**의 의도를 요청을 처리할 기회를 여러 객체에 주어 보내는 쪽과 받는 쪽의 결합을 피하는 것이라고 씁니다. 받는 객체들을 사슬로 엮고, 한 객체가 처리할 때까지 요청을 넘깁니다. 보내는 쪽은 누가 처리할지 모르며, GoF는 이것을 **암묵적 수신자**라고 부릅니다.",
          "Express의 **미들웨어**가 이 모양입니다. 응답을 끝내지 않는 미들웨어는 next()를 불러 다음 함수에 넘겨야 하고, 그러지 않으면 요청이 걸린 채 남습니다. lab의 사슬에 IP 차단 처리자를 더하자 새 함수 1개가 생기고, 기존 함수 중에는 사슬을 조립하는 New만 1줄 바뀌었습니다. 엔드포인트는 하나도 바뀌지 않았습니다.",
        ],
        note: {
          kind: "cost",
          text: "이제 처리자의 순서가 곧 동작입니다. Express 문서도 먼저 등록한 미들웨어가 먼저 실행되므로 순서가 중요하다고 적습니다. 순서를 바꾸면 무엇이 달라질까요?",
        },
      },
      {
        keyword: "처리자 순서",
        title: "순서에 따라 달라지는 요청 수 제한",
        scene: "order",
        body: [
          "lab은 NAT 뒤의 같은 IP에서 요청 1000개를 보냈습니다. 5개 중 1개만 올바른 토큰을 가졌고(200개), **레이트 리밋** 예산은 IP당 300개입니다. 인증을 먼저 두면 토큰 없는 800개는 인증에서 401로 끝나 예산에 세지 않았습니다. 예산에 센 요청은 200개였고, 토큰 있는 요청 200개가 모두 성공했습니다.",
          "제한을 먼저 두면 1000개가 모두 예산에 세졌습니다. 토큰 없는 요청이 예산을 써 버려, 토큰 있는 요청은 200개 중 60개만 성공했습니다. 반대로 인증 처리자는 1000번이 아니라 300번만 실행됐습니다. 인증 비용을 아끼려면 제한이 앞에, 사용자별로 세려면 인증이 앞에 와야 합니다.",
        ],
        note: {
          kind: "limit",
          text: "순서는 어떤 처리자가 요청을 보는지를 정합니다. 그런데 어느 처리자도 답하지 않는 요청은 어떻게 될까요?",
        },
      },
      {
        keyword: "사슬 끝",
        title: "아무도 답하지 않고 사슬 끝에 닿는 요청",
        scene: "falloff",
        body: [
          "GoF는 받는 쪽이 정해져 있지 않으므로 요청이 처리된다는 보장이 없고, 아무도 처리하지 않은 채 사슬 끝에 떨어질 수 있다고 씁니다. 사슬을 잘못 구성했을 때도 그렇습니다.",
          "lab은 토큰을 가진 요청 100개 중 20개를 어느 처리자도 모르는 경로로 보냈습니다. 마지막 처리자가 없는 사슬에서는 net/http 서버가 100개 모두에 200을 보냈고, 모르는 경로 20개의 본문은 비어 있었습니다. 사슬 끝에 404를 답하는 처리자를 두자 20개가 404가 됐습니다. Express 문서도 404는 모든 미들웨어와 라우트를 실행했는데 아무도 응답하지 않았다는 뜻이며, 스택 맨 아래에 404 미들웨어를 두라고 안내합니다.",
        ],
        note: {
          kind: "cost",
          text: "사슬 끝에는 항상 받는 처리자를 둬야 합니다. 처리자가 늘면 요청 하나가 지나가는 비용은 얼마나 늘까요?",
        },
      },
      {
        keyword: "단락",
        title: "처리자 수와 먼저 거절하는 비용",
        scene: "cost",
        body: [
          "기록한 실행은 Go 사슬에서 요청 하나의 비용을 go test -bench로 6번씩 쟀습니다(-cpu 1, 중앙값). 넘기기만 하는 처리자가 1개면 75.37 ns, 4개면 135.4 ns, 16개면 583.9 ns였습니다. 16개 사슬이라도 첫 처리자가 거절하면 49.03 ns로 끝났습니다. Apple M4 Pro 한 대의 로컬 실행이므로 숫자는 환경마다 다릅니다.",
          "GoF가 두 패턴을 직접 비교하지는 않지만, 이 항목은 중간에 끝낼 수 있다는 점을 **데코레이터**와의 차이로 봅니다. GoF는 데코레이터가 요청을 감싼 구성 요소에 넘기고, 넘기기 전후에 일을 더할 수 있다고 씁니다. Java Servlet의 Filter는 다음 필터를 부르거나, 부르지 않아 요청 처리를 막을 수 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "코드에서는 New에 쓴 줄 순서가 사슬의 순서였습니다. 설정 파일로 사슬을 만들 때는 순서를 누가 정할까요?",
        },
      },
      {
        keyword: "route",
        title: "설정 파일에서 처리자 순서 고정하기",
        scene: "caddy",
        body: [
          "Caddy 문서는 많은 지시어가 HTTP 처리자 사슬을 바꾸고 그 순서가 중요해서, Caddyfile 어댑터가 기본 순서에 따라 지시어를 정렬한다고 설명합니다. **route** 블록 안의 지시어는 정렬하지 않고 쓴 순서를 지킵니다.",
          "Caddy 2.11.9의 caddy adapt로 확인했습니다. respond를 basic_auth보다 먼저 쓴 Caddyfile은 route 밖에서 authentication, static_response 순서로 정렬됐습니다. 같은 두 줄을 route 안에 쓰자 static_response가 앞에 남았습니다. Caddy 문서와 소스에서 respond는 상태가 103일 때만 다음 처리자로 넘기므로, 이 순서라면 /admin 요청은 인증 전에 답을 받습니다. 이 항목의 설정 예시는 route 안에 basic_auth를 먼저, 404 respond를 마지막에 두었고, caddy adapt --validate를 통과했습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Chain of Responsibility",
        gloss:
          "A behavioral pattern that gives more than one object a chance to handle a request, chaining the receivers and passing the request along until one handles it.",
      },
      {
        term: "Implicit receiver",
        gloss:
          "The sender of a request does not know which object will handle it. It only knows the first handler of the chain.",
      },
      {
        term: "Middleware",
        gloss:
          "In Express, functions that run in turn between the request and the response. Each ends the response or calls next() to pass control on.",
      },
      {
        term: "Rate limiting",
        gloss: "Capping how many requests are accepted in a period of time.",
        slug: "rate-limiting",
      },
      {
        term: "Decorator",
        gloss:
          "A structural pattern that wraps an object in another with the same interface to add responsibilities. The wrapper forwards requests to the wrapped object.",
        slug: "decorator",
      },
      {
        term: "route",
        gloss:
          "A Caddyfile directive whose HTTP handler directives are not re-sorted and join the chain in the order written.",
      },
    ],
    chapters: [
      {
        keyword: "Direct calls",
        title: "Each endpoint calls the checks itself",
        scene: "direct",
        body: [
          "Four endpoints of an HTTP server (orders, users, reports, coupons) all need authentication and a request limit. The simplest code has each endpoint function call both checks at its top.",
          "This entry's Go lab added an IP block list check that way. Compared declaration by declaration, all 4 endpoint functions changed and 16 lines were added. Each endpoint knows which checks run and in what order.",
        ],
        note: {
          kind: "limit",
          text: "Every new check means editing every endpoint. What if the request went to a list of handlers, and each handler either answered it or passed it on?",
        },
      },
      {
        keyword: "Chain of Responsibility",
        title: "Passing the request along a chain of handlers",
        scene: "chain",
        body: [
          "GoF give the intent of **Chain of Responsibility** as avoiding coupling the sender of a request to its receiver by giving more than one object a chance to handle the request. The receiving objects are chained, and the request is passed along until an object handles it. The sender does not know who will handle it; GoF say the request has an **implicit receiver**.",
          "Express **middleware** has this shape. A middleware function that does not end the request-response cycle must call next() to pass control on; otherwise the request is left hanging. Adding the IP block list to the lab's chain took 1 new function, and the only existing function that changed was New, which assembles the chain, by 1 line. No endpoint changed.",
        ],
        note: {
          kind: "cost",
          text: "Now the order of the handlers is the behavior. The Express docs note that middleware loaded first runs first, so the order matters. What changes when the order changes?",
        },
      },
      {
        keyword: "Handler order",
        title: "A request limit that depends on order",
        scene: "order",
        body: [
          "The lab sent 1000 requests from one IP behind NAT. One in five carried the valid token (200 requests), and the **rate limiting** budget was 300 per IP. With auth first, the 800 requests without a token ended at auth with 401 and never counted against the budget. 200 requests were counted, and all 200 token requests were served.",
          "With the limit first, all 1000 were counted. Requests without a token used up the budget, and only 60 of the 200 token requests were served. In exchange, the auth handler ran 300 times instead of 1000. To save the cost of auth, put the limit first; to count per user, put auth first.",
        ],
        note: {
          kind: "limit",
          text: "Order decides which handlers see a request. But what happens to a request that no handler answers?",
        },
      },
      {
        keyword: "End of the chain",
        title: "A request that reaches the end unanswered",
        scene: "falloff",
        body: [
          "GoF note that since a request has no explicit receiver, there is no guarantee it will be handled: it can fall off the end of the chain without ever being handled. It can also go unhandled when the chain is not configured properly.",
          "The lab sent 100 requests with the token, 20 of them to paths no handler knows. With no last handler, the net/http server sent 200 for all 100, and the 20 unknown paths got an empty body. With a handler that answers 404 at the end, those 20 got 404. The Express docs say the same: a 404 means Express ran all middleware and routes and none of them responded, so add a 404 middleware at the very bottom of the stack.",
        ],
        note: {
          kind: "cost",
          text: "A chain always needs a handler at its end that answers. And as handlers are added, how much does one request cost to pass through?",
        },
      },
      {
        keyword: "Short circuit",
        title: "Chain length and the cost of rejecting early",
        scene: "cost",
        body: [
          "The recorded run timed one request through the Go chain with go test -bench, 6 runs each (-cpu 1, median). With 1 handler that only passes on it took 75.37 ns, with 4 it took 135.4 ns, and with 16 it took 583.9 ns. In a 16-handler chain whose first handler rejects, it ended in 49.03 ns. These are local runs on one Apple M4 Pro, and the numbers vary by machine.",
          "GoF do not compare the two patterns directly, but this entry reads the ability to stop midway as what sets the chain apart from a **decorator**. GoF say a decorator forwards requests to its component and may do more before and after forwarding. A Java Servlet Filter either invokes the next filter or does not, which blocks the request processing.",
        ],
        note: {
          kind: "limit",
          text: "In code, the order of the lines in New was the order of the chain. When a configuration file builds the chain, who decides the order?",
        },
      },
      {
        keyword: "route",
        title: "Fixing the handler order in a configuration file",
        scene: "caddy",
        body: [
          "The Caddy docs explain that many directives manipulate the HTTP handler chain and their order matters, so the Caddyfile adapter sorts directives by a built-in order. Directives inside a **route** block are not re-sorted and keep the order they are written in.",
          "caddy adapt from Caddy 2.11.9 showed it. A Caddyfile with respond written before basic_auth was sorted to authentication, static_response outside route. The same two lines inside route kept static_response first. Per the Caddy docs and source, respond passes to the next handler only for status 103, so in that order a request to /admin would be answered before authentication. This entry's config example puts basic_auth first and a 404 respond last inside route, and passed caddy adapt --validate.",
        ],
      },
    ],
  },
};
