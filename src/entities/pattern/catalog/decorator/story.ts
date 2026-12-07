import type { SceneId } from "@/entities/pattern/catalog/decorator/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/decorator.tsv
// 기록한 실행: research/verify/decorator/run.sh (results.tsv, recordedRuns.ts)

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
        term: "데코레이터",
        gloss:
          "객체에 책임을 동적으로 덧붙이는 구조 패턴입니다. 기능 확장에서 하위 클래스를 대신하고, 다른 이름은 Wrapper입니다.",
      },
      {
        term: "컴포넌트",
        gloss:
          "데코레이터와 감싸이는 객체가 함께 따르는 인터페이스입니다. lab에서는 http.RoundTripper입니다.",
      },
      {
        term: "하위 클래스 폭발",
        gloss:
          "독립적인 기능의 모든 조합을 하위 클래스로 만들려다 클래스 수가 크게 늘어나는 문제입니다.",
      },
      {
        term: "재시도",
        gloss: "일시적인 실패를 같은 요청을 다시 보내 넘기는 패턴입니다.",
        slug: "retry",
      },
      {
        term: "타임아웃",
        gloss: "응답을 기다리는 시간에 상한을 둬 자원이 묶이지 않게 하는 패턴입니다.",
        slug: "timeout",
      },
    ],
    chapters: [
      {
        keyword: "조합별 타입",
        title: "기능 조합마다 클라이언트 타입 만들기",
        scene: "combo",
        body: [
          "서비스의 HTTP 클라이언트에 로그, 재시도, 인증 헤더를 붙여야 합니다. 호출하는 곳마다 필요한 기능이 다르면, 가장 먼저 떠오르는 방법은 필요한 조합마다 클라이언트 타입을 하나씩 만드는 것입니다. 상속을 쓰는 언어라면 조합마다 하위 클래스를 만드는 셈입니다.",
          "이 항목의 기록은 Go로 작은 lab을 만들고, 기능 3개(Log, Retry, Auth)의 조합마다 RoundTrip 메서드를 가진 타입을 하나씩 생성해 go/parser로 셌습니다. 모든 조합을 지원하는 데 타입 7개가 필요했고, 기능마다 같은 코드가 4곳에 들어갔습니다.",
          "GoF는 같은 문제를 그래픽 툴킷 예로 설명합니다. 상속으로 테두리를 붙이면 모든 하위 클래스 인스턴스에 테두리가 생기고, 테두리는 정적으로 정해져 클라이언트가 언제 어떻게 붙일지 고를 수 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "기능은 계속 늘어납니다. 요청 수를 세는 Metrics 기능 하나를 더하면 타입은 몇 개가 될까요?",
        },
      },
      {
        keyword: "하위 클래스 폭발",
        title: "기능 하나에 두 배로 느는 타입",
        scene: "explode",
        body: [
          "기록한 실행에서 Metrics를 더하자 조합 타입은 7개에서 15개가 됐고, 코드는 152줄에서 312줄이 됐습니다. 기능마다 같은 코드가 8곳에 들어갔습니다. 기능이 n개면 빈 조합을 뺀 조합은 2^n - 1개입니다.",
          "GoF는 독립적인 확장이 많아 모든 조합을 지원하려다 하위 클래스가 폭발할 때를 데코레이터를 쓸 조건으로 듭니다. 클래스 정의가 숨겨져 있거나 상속할 수 없을 때도 같은 조건에 넣습니다.",
          "lab의 테스트는 15개 타입이 같은 기능을 같은 순서로 쌓은 데코레이터 체인과 똑같이 동작하는지 확인했습니다. 동작은 같고, 쓰고 고칠 코드의 양이 다릅니다.",
        ],
        note: {
          kind: "limit",
          text: "재시도 코드를 고치면 8곳을 함께 고쳐야 합니다. 그렇다면 기능 하나를 객체 하나로 만들고, 그 객체가 클라이언트를 감싸 같은 인터페이스로 넘기면 어떨까요? 이 아이디어가 **데코레이터**입니다.",
        },
      },
      {
        keyword: "데코레이터",
        title: "같은 인터페이스로 감싸 기능 덧붙이기",
        scene: "wrap",
        body: [
          "**데코레이터**는 객체에 책임을 동적으로 덧붙이고, 기능 확장에서 하위 클래스를 대신합니다. GoF는 책임을 덧붙일 객체의 인터페이스를 **컴포넌트**라고 부릅니다. 데코레이터는 이 인터페이스를 그대로 따르므로 클라이언트는 데코레이터가 있는지 모릅니다. 데코레이터는 요청을 컴포넌트에 넘기고, 넘기기 전이나 후에 자기 일을 합니다.",
          "Go에서 컴포넌트는 http.RoundTripper입니다. lab의 Logging, Metrics, Retry, Auth, Timeout은 각각 다음 RoundTripper를 필드로 품은 RoundTripper이고, Chain(base, Logging(w), Metrics(n), Retry(3, 0), Auth(token))처럼 필요한 것만 골라 쌓습니다. http.Client의 Transport 필드가 RoundTripper이므로 감싼 값을 그대로 넣습니다.",
          "기능 5개에 타입은 5개였고, 데코레이터 패키지는 126줄이었습니다. 기능을 하나 더하면 타입도 하나 늘어납니다. [어댑터](adapter)는 객체에 다른 인터페이스를 주지만, 데코레이터는 책임만 바꾸고 인터페이스는 그대로 둡니다.",
        ],
        note: {
          kind: "cost",
          text: "조합을 타입이 아니라 쌓는 순서로 표현하게 됐습니다. 같은 기능을 다른 순서로 쌓아도 결과가 같을까요?",
        },
      },
      {
        keyword: "감싸는 순서",
        title: "쌓는 순서에 따라 달라지는 결과",
        scene: "order",
        body: [
          "각 층은 바깥 층이 넘겨준 요청만 봅니다. 기록한 실행에서 Logging을 Auth 바깥에 두자 호출 10번의 로그 10줄 중 토큰이 찍힌 줄은 0줄이었고, 안쪽에 두자 10줄 모두에 토큰이 찍혔습니다. 백엔드가 받은 헤더는 두 경우가 같았습니다.",
          "Metrics도 자리에 따라 세는 대상이 바뀝니다. 백엔드가 503, 503, 200 순서로 답할 때, Retry 바깥의 Metrics는 호출 10건을 셌고 안쪽의 Metrics는 시도 30건을 셌습니다. 어느 쪽이 맞는지는 지표로 답할 질문이 정합니다.",
          "lab의 Auth는 요청을 복제한 뒤 헤더를 넣습니다. Go 문서는 RoundTrip이 요청을 수정하면 안 된다고 정하고 있어, 호출한 쪽의 요청 객체에는 토큰이 남지 않습니다. 같은 문서는 RoundTrip이 응답을 해석하거나 인증 같은 상위 프로토콜 처리를 하지 말라고도 적습니다. lab의 Retry와 Auth는 이 권고와 달리 상태 코드를 보고 헤더를 넣습니다. golang.org/x/oauth2의 Transport도 RoundTripper로 Authorization 헤더를 붙입니다.",
        ],
        note: {
          kind: "limit",
          text: "순서가 가장 크게 갈리는 짝은 재시도와 타임아웃입니다. 타임아웃을 재시도 바깥에 둘까요, 안쪽에 둘까요?",
        },
      },
      {
        keyword: "재시도와 타임아웃",
        title: "재시도와 타임아웃의 순서 정하기",
        scene: "timeout",
        body: [
          "lab의 백엔드는 처음 두 시도에 응답하지 않고 세 번째에 바로 답합니다. Timeout(100ms)을 Retry(3) 바깥에 두면 첫 시도가 100 ms를 다 써서 다시 시도하지 못하고 deadline 오류로 끝났습니다(6번 모두, 중앙값 101.0 ms). Retry를 바깥에 두면 시도마다 100 ms가 주어져 세 번째 시도에서 200을 받았습니다(6번 모두, 중앙값 202.1 ms).",
          "바깥의 **타임아웃**은 호출 전체의 예산이고, 안쪽의 타임아웃은 시도 하나의 예산입니다. 안쪽에만 두면 호출 전체가 시도 횟수에 타임아웃을 곱한 시간에 재시도 사이의 대기를 더한 만큼 걸릴 수 있습니다. Go의 http.Client.Timeout은 연결, 리디렉션, 응답 본문 읽기까지 포함한 요청 전체의 제한이고 Transport로 가는 요청을 취소하므로, 시도별 Timeout 데코레이터와 함께 두면 두 예산을 모두 걸 수 있습니다.",
          "**재시도**는 같은 요청을 다시 보낼 수 있을 때만 씁니다. lab의 Retry는 본문이 없거나 GetBody로 본문을 다시 만들 수 있는 요청만 다시 보냅니다.",
        ],
        note: {
          kind: "cost",
          text: "기능마다 객체가 하나씩 생기고, 호출은 층마다 한 번씩 더 거칩니다. 이 층들은 얼마나 들까요?",
        },
      },
      {
        keyword: "층마다 비용",
        title: "층을 쌓는 비용 재기",
        scene: "bench",
        body: [
          "기록한 실행은 go test -bench로 넘기기만 하는 층을 0개에서 8개까지 쌓아 6번씩 쟀습니다(-cpu 1, 중앙값). 0층은 0.77 ns, 1층은 1.28 ns, 8층은 6.16 ns였고 할당은 없었습니다. 층 하나에 약 0.67 ns입니다.",
          "비용은 감싸는 구조보다 층이 하는 일에서 나왔습니다. Logging은 160.7 ns에 할당 2번, 요청을 복제하는 Auth는 255.3 ns에 할당 6번이었고, 네 층을 모두 쌓으면 473.8 ns에 할당 8번이었습니다. Apple M4 Pro 한 대의 로컬 실행이므로 숫자는 환경마다 다릅니다.",
          "GoF는 단점 두 가지를 적습니다. 데코레이터로 감싼 객체는 원래 객체와 같은 객체가 아니므로 객체 정체성에 기대면 안 되고, 비슷하게 생긴 작은 객체가 많아져 익히고 디버깅하기 어려울 수 있습니다.",
          "감싸지 않은 클라이언트로 부르는 호출은 층을 모두 건너뜁니다. 이 항목의 설정 예시는 golangci-lint forbidigo로 http.Get과 http.DefaultClient를 막습니다. 기록한 실행에서 우회하는 호출 2곳을 찾았고, analyze-types를 끄자 같은 파일에서 0곳이었습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Decorator",
        gloss:
          "A structural pattern that attaches responsibilities to an object dynamically, as an alternative to subclassing. Also known as Wrapper.",
      },
      {
        term: "Component",
        gloss:
          "The interface that decorators and the object they wrap both conform to. In the lab, http.RoundTripper.",
      },
      {
        term: "Subclass explosion",
        gloss:
          "The growth in classes that comes from supporting every combination of independent extensions with subclasses.",
      },
      {
        term: "Retry",
        gloss: "A pattern that gets past a transient failure by sending the same request again.",
        slug: "retry",
      },
      {
        term: "Timeout",
        gloss: "A pattern that caps how long a call waits for a response so resources aren't held.",
        slug: "timeout",
      },
    ],
    chapters: [
      {
        keyword: "Type per combination",
        title: "One client type for each combination of features",
        scene: "combo",
        body: [
          "A service's HTTP client needs logging, retry and an auth header. When each caller needs a different set, the first idea is one client type per combination. In a language with inheritance, that is a subclass per combination.",
          "The recorded runs for this entry built a small Go lab, generated one type with a RoundTrip method for each combination of 3 features (Log, Retry, Auth), and counted with go/parser. Supporting every combination took 7 types, and each feature's code appeared in 4 places.",
          "GoF describe the same problem with a GUI toolkit. Inheriting a border puts a border around every subclass instance, and the choice is made statically, so a client can't control how and when to add it.",
        ],
        note: {
          kind: "limit",
          text: "Features keep coming. Add one more, Metrics, which counts requests: how many types then?",
        },
      },
      {
        keyword: "Subclass explosion",
        title: "Types double with each feature",
        scene: "explode",
        body: [
          "In the recorded run, adding Metrics took the combination types from 7 to 15, and the code from 152 to 312 lines. Each feature's code appeared in 8 places. With n features there are 2^n - 1 non-empty combinations.",
          "GoF list it as a reason to use Decorator: a large number of independent extensions would produce an explosion of subclasses to support every combination. A class definition that is hidden or otherwise unavailable for subclassing is the same case.",
          "The lab's test checked that each of the 15 types behaves exactly like a decorator chain with the same features in the same order. The behavior is the same; the amount of code to write and change is not.",
        ],
        note: {
          kind: "limit",
          text: "A fix to the retry code now has to be made in 8 places. So what if each feature were its own object that wraps the client and forwards through the same interface? That idea is the **decorator**.",
        },
      },
      {
        keyword: "Decorator",
        title: "Wrap behind the same interface to add behavior",
        scene: "wrap",
        body: [
          "A **decorator** attaches additional responsibilities to an object dynamically, as a flexible alternative to subclassing. GoF call the interface of the objects that can have responsibilities added the **component**. The decorator conforms to that interface, so its presence is transparent to clients. It forwards requests to the component and may do its own work before or after forwarding.",
          "In Go the component is http.RoundTripper. The lab's Logging, Metrics, Retry, Auth and Timeout are each a RoundTripper holding the next RoundTripper in a field, stacked as needed, as in Chain(base, Logging(w), Metrics(n), Retry(3, 0), Auth(token)). http.Client's Transport field is a RoundTripper, so the wrapped value goes straight in.",
          "Five features took five types, and the decorator package was 126 lines. One more feature means one more type. An [adapter](adapter) gives an object a different interface; a decorator changes only its responsibilities and keeps the interface.",
        ],
        note: {
          kind: "cost",
          text: "A combination is now expressed by the order of the stack, not by a type. Does the same set of features in a different order give the same result?",
        },
      },
      {
        keyword: "Order of layers",
        title: "The order of the stack changes the result",
        scene: "order",
        body: [
          "Each layer sees only the request the layer outside hands it. In the recorded run, with Logging outside Auth, 0 of the 10 log lines for 10 calls held the token; with Logging inside, all 10 did. The backend received the same headers either way.",
          "Metrics counts something different depending on its place. With a backend answering 503, 503, 200, Metrics outside Retry counted 10 calls and Metrics inside counted 30 attempts. Which one is right depends on the question the metric answers.",
          "The lab's Auth clones the request before setting the header. The Go docs say RoundTrip should not modify the request, so the caller's request object never holds the token. The same docs also say RoundTrip should not interpret the response or handle higher-level protocol details such as authentication. The lab's Retry and Auth depart from that by reading the status code and setting a header; golang.org/x/oauth2's Transport also adds an Authorization header in a RoundTripper.",
        ],
        note: {
          kind: "limit",
          text: "The pair where order matters most is retry and timeout. Does the timeout go outside the retry, or inside?",
        },
      },
      {
        keyword: "Retry and timeout",
        title: "Choose the order of retry and timeout",
        scene: "timeout",
        body: [
          "The lab's backend doesn't answer the first two attempts and answers the third at once. With Timeout(100ms) outside Retry(3), the first attempt used up the 100 ms, so no retry could run and the call ended in a deadline error (all 6 runs, median 101.0 ms). With Retry outside, each attempt got its own 100 ms, and the third attempt got a 200 (all 6 runs, median 202.1 ms).",
          "A **timeout** outside is a budget for the whole call; inside, it is a budget per attempt. With only the inner one, a call can take up to the number of attempts times the timeout, plus the waits between retries. Go's http.Client.Timeout limits the whole request, including connection time, redirects and reading the response body, and cancels requests to the underlying Transport, so together with a per-attempt Timeout decorator both budgets apply.",
          "A **retry** is for requests that can be sent again. The lab's Retry resends only requests with no body or whose body GetBody can rebuild.",
        ],
        note: {
          kind: "cost",
          text: "Each feature is now an object, and every call passes one more layer per feature. What do those layers cost?",
        },
      },
      {
        keyword: "Cost per layer",
        title: "Measure what the layers cost",
        scene: "bench",
        body: [
          "The recorded run used go test -bench to stack 0 to 8 layers that only forward the call, 6 runs each (-cpu 1, median). 0 layers took 0.77 ns, 1 layer 1.28 ns and 8 layers 6.16 ns, with no allocations: about 0.67 ns per layer.",
          "The cost came from what the layers do, not from the wrapping. Logging took 160.7 ns with 2 allocations, Auth, which clones the request, 255.3 ns with 6, and all four stacked 473.8 ns with 8. These are local runs on one Apple M4 Pro, so the numbers differ by machine.",
          "GoF note two liabilities. A decorated component is not identical to the component itself, so you shouldn't rely on object identity, and a design with many little objects that look alike can be hard to learn and debug.",
          "A call made with an undecorated client skips every layer. This entry's config example uses golangci-lint forbidigo to forbid http.Get and http.DefaultClient. In the recorded run it found the 2 calls that bypass the chain, and 0 in the same file with analyze-types off.",
        ],
      },
    ],
  },
};
