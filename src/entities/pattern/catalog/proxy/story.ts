import type { SceneId } from "@/entities/pattern/catalog/proxy/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/proxy.tsv
// 기록한 실행: research/verify/proxy/run.sh (results.tsv, recordedRuns.ts)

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
        term: "프록시",
        gloss:
          "다른 객체에 대한 접근을 통제하려고 그 객체를 대신하는 대리 객체입니다. 다른 이름은 Surrogate입니다.",
      },
      {
        term: "실제 대상",
        gloss:
          "프록시가 대신하는 원래 객체입니다. GoF의 RealSubject이고, lab에서는 리포트 저장소입니다.",
      },
      {
        term: "가상 프록시",
        gloss: "만들기 비싼 객체를 처음 필요할 때 만드는 프록시입니다.",
      },
      {
        term: "캐시 프록시",
        gloss: "실제 대상에서 읽은 결과를 기억해 같은 요청에 대신 답하는 프록시입니다.",
      },
      {
        term: "보호 프록시",
        gloss: "호출한 쪽에 필요한 권한이 있는지 확인한 뒤 실제 대상에 넘기는 프록시입니다.",
      },
      {
        term: "원격 프록시",
        gloss: "다른 주소 공간에 있는 객체를 로컬에서 대신하는 프록시입니다.",
      },
      {
        term: "리버스 프록시",
        gloss: "클라이언트 요청을 대신 받아 뒤의 서버로 전달하고 응답을 돌려주는 서버입니다.",
        slug: "reverse-proxy",
      },
    ],
    chapters: [
      {
        keyword: "실제 대상",
        title: "무거운 객체를 시작할 때 바로 만들기",
        scene: "eager",
        body: [
          "리포트 서비스는 시작할 때 리포트 저장소를 만듭니다. 저장소는 리포트 50,000개의 본문(1 KB씩)을 메모리에 올리고 체크섬을 계산합니다. GoF는 대리 객체가 대신하게 될 이런 원래 객체를 **실제 대상**(RealSubject)이라고 부릅니다.",
          "이 항목의 기록은 Go로 작은 lab을 만들어 새 프로세스를 6번씩 띄우고 쟀습니다. 저장소를 시작할 때 만들면 요청을 하나도 받기 전에 28.6 ms를 쓰고, 살아 있는 힙이 53.0 MB가 됐습니다(중앙값).",
          "GoF는 같은 문제를 문서 편집기로 설명합니다. 큰 래스터 이미지는 만들기 비싸지만 문서는 빨리 열려야 하고, 모든 이미지가 한꺼번에 보이지도 않으므로 처음에 다 만들 필요가 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "리포트를 한 번도 읽지 않는 프로세스도 같은 비용을 냅니다. 저장소와 같은 인터페이스를 가진 대리 객체를 두고, 처음 쓸 때 저장소를 만들게 하면 어떨까요?",
        },
      },
      {
        keyword: "가상 프록시",
        title: "처음 쓸 때 만드는 가상 프록시 두기",
        scene: "virtual",
        body: [
          "**프록시**는 다른 객체에 대한 접근을 통제하려고 그 객체를 대신하는 대리 객체입니다. 프록시는 실제 대상과 같은 인터페이스를 제공해 실제 대상이 올 자리에 대신 들어갑니다. GoF는 비싼 객체를 필요할 때 만드는 프록시를 **가상 프록시**라고 부릅니다.",
          "lab의 Lazy는 Reports 인터페이스를 구현하고, sync.OnceValue로 첫 호출에서 저장소를 한 번만 만듭니다. 기록한 실행에서 시작 비용은 0.003 ms, 요청 전 힙은 0.0 MB였고, 첫 Get이 29.0 ms를 쓰면서 힙이 53.0 MB가 됐습니다. 저장소를 만든 뒤 Lazy를 거치는 호출은 직접 부를 때보다 2.94 ns 더 들었습니다.",
          "Go 문서는 OnceValue가 돌려준 함수를 동시에 불러도 되고 f는 한 번만 실행된다고 적습니다. 이 항목의 Go 테스트는 첫 호출 64개를 동시에 보내도 저장소가 하나만 만들어지는지 확인합니다.",
        ],
        note: {
          kind: "cost",
          text: "시작 비용이 거의 없어진 대신 첫 요청이 29.0 ms를 냅니다. 프록시가 호출을 언제 넘길지 정할 수 있다면, 넘길 필요가 있는지도 정할 수 있지 않을까요?",
        },
      },
      {
        keyword: "캐시 프록시",
        title: "반복되는 읽기에 대신 답하는 캐시 프록시 두기",
        scene: "cache",
        body: [
          "GoF가 적용 조건으로 드는 프록시는 원격 프록시, 가상 프록시, 보호 프록시, 스마트 참조입니다. 이 넷에는 없지만, 같은 구조로 읽은 결과를 기억해 두면 **캐시 프록시**가 됩니다. lab의 Caching은 렌더링한 리포트를 정해진 수만큼, 가장 오래 안 쓴 것부터 버리며 기억합니다.",
          "기록한 실행은 리포트 2,000개 중 1,624개에 걸친 요청 20,000건(고정 시드로 생성한 Zipf 분포, 운영 트래픽 아님)을 6번씩 다시 보냈습니다. 직접 부르면 요청당 12.55 µs였습니다. 캐시 크기 20, 100, 500에서 적중률은 38.1%, 61.2%, 81.8%였고, 요청당 시간은 8.05, 4.97, 2.42 µs였습니다(중앙값).",
          "lab의 Caching은 [캐시 어사이드](cache-aside)와 같은 순서로 읽습니다. 캐시에 없으면 실제 대상에서 읽어 캐시에 넣고 돌려줍니다. 다른 점은 이 순서를 호출하는 코드가 아니라 같은 인터페이스 뒤의 프록시가 맡는다는 것입니다.",
        ],
        note: {
          kind: "cost",
          text: "쓰기가 있으면 캐시가 낡습니다. lab의 Caching은 Delete한 리포트를 지우고, Purge 뒤에는 무엇이 지워졌는지 몰라 캐시를 비웁니다. 프록시는 호출을 막을 수도 있습니다. 사용자마다 할 수 있는 일이 다르면 어떨까요?",
        },
      },
      {
        keyword: "보호 프록시",
        title: "역할을 확인하는 보호 프록시 두기",
        scene: "guard",
        body: [
          "**보호 프록시**는 원래 객체에 대한 접근을 통제합니다. GoF는 객체마다 접근 권한이 달라야 할 때 보호 프록시가 쓸모 있다고 하고, 보호 프록시가 호출한 쪽에 요청에 필요한 권한이 있는지 확인한다고 적습니다.",
          "lab의 Guard는 Delete에 admin 역할을, Purge에 admin이나 ops 역할을 요구하고, 통과시킨 호출을 감사 로그에 남깁니다. 기록한 실행의 호출 6개 중 viewer의 Delete와 Purge, ops의 Delete가 거절됐습니다. admin의 Delete 2개와 ops의 Purge 1개가 통과해 감사 로그에 3줄이 남았습니다.",
          "Guard를 거치는 호출은 직접 부를 때보다 0.51 ns 더 들었습니다. 호출하는 코드는 바뀌지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "그런데 저장소에서 지워진 리포트는 180개였고, 감사 로그의 Delete는 2줄이었습니다. 나머지 178개는 어디로 지워졌을까요?",
        },
      },
      {
        keyword: "자기 호출",
        title: "프록시를 거치지 않는 자기 호출",
        scene: "bypass",
        body: [
          "ops의 Purge는 Guard를 지나 저장소의 Purge가 되고, 저장소의 Purge는 오래된 리포트마다 저장소 자신의 Delete를 부릅니다. 이 Delete 178번은 Guard를 거치지 않아 admin 검사도 감사 로그도 없었습니다. 프록시는 자기를 거친 호출만 봅니다.",
          "Spring 문서는 같은 현상을 설명합니다. Spring AOP는 프록시 기반이라, 대상 객체가 this로 자기 메서드를 부르면 호출이 프록시가 아니라 대상으로 바로 가서 어드바이스가 실행되지 않습니다. 문서가 가장 먼저 권하는 방법은 자기 호출이 생기지 않게 코드를 고치는 것입니다.",
          "TypeScript 예시의 withCallLog는 JavaScript의 Proxy 객체로 같은 프록시를 만듭니다. 이 항목의 테스트에서 purge 1번은 기록됐지만 그 안의 delete 180번은 기록되지 않았습니다. MDN은 프록시가 원래 객체와 다른 정체성을 가진 다른 객체이고, Map처럼 내부 슬롯을 가진 객체는 빈 핸들러로 그대로 넘길 수 없다고 적습니다.",
          "실제 대상을 프록시 밖에서 직접 만드는 코드도 같은 구멍입니다. 이 항목의 설정 예시는 ESLint로 reportProxy.ts 밖에서 reportStore를 import하면 오류를 냅니다. 기록한 실행에서 정적 import 1곳과 import() 1곳이 걸렸고, no-restricted-syntax를 끄자 import()는 걸리지 않았습니다. ESLint 문서는 no-restricted-imports가 정적 import에만 적용된다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "프록시는 같은 인터페이스로 다른 객체를 감싼다는 점에서 데코레이터와 닮았고, 리버스 프록시와는 이름이 같습니다. 셋은 무엇이 다를까요?",
        },
      },
      {
        keyword: "프록시와 데코레이터",
        title: "데코레이터, 리버스 프록시와 구분하기",
        scene: "compare",
        body: [
          "GoF는 [데코레이터](decorator)가 프록시와 구현이 비슷할 수 있지만 목적이 다르다고 씁니다. 데코레이터는 객체에 책임을 더하고, 프록시는 객체에 대한 접근을 통제합니다. 프록시는 기능을 동적으로 붙이고 떼거나 재귀로 겹쳐 쓰려는 것이 아니고, 프록시와 실제 대상 사이의 관계 하나를 정적으로 표현합니다.",
          "**원격 프록시**는 다른 주소 공간에 있는 객체를 로컬에서 대신합니다. gRPC 클라이언트의 스텁은 서비스와 같은 메서드를 구현한 로컬 객체이고, 호출 인자를 프로토콜 버퍼 메시지로 감싸 서버로 보내고 서버의 응답을 돌려줍니다. gRPC 문서는 스텁을 프록시라고 부르지 않으며, 원격 프록시의 예로 보는 것은 이 항목의 해석입니다.",
          "**리버스 프록시**는 같은 발상을 네트워크 수준에서 씁니다. NGINX는 요청을 지정한 프록시 대상 서버로 보내고, 응답을 받아 클라이언트에 돌려줍니다. Go의 httputil.ReverseProxy도 요청을 다른 서버로 보내고 응답을 클라이언트에 돌려주는 HTTP Handler이고, 실제 요청은 Transport 필드의 RoundTripper가 보냅니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Proxy",
        gloss:
          "A surrogate or placeholder for another object that controls access to it. Also known as Surrogate.",
      },
      {
        term: "Real subject",
        gloss:
          "The original object a proxy stands in for. GoF's RealSubject; in the lab, the report store.",
      },
      {
        term: "Virtual proxy",
        gloss: "A proxy that creates an expensive object on demand.",
      },
      {
        term: "Caching proxy",
        gloss:
          "A proxy that keeps results read from the real subject and answers repeated requests itself.",
      },
      {
        term: "Protection proxy",
        gloss:
          "A proxy that checks the caller has the permissions a request needs before passing it on.",
      },
      {
        term: "Remote proxy",
        gloss: "A proxy that is a local representative for an object in a different address space.",
      },
      {
        term: "Reverse proxy",
        gloss:
          "A server that takes client requests, passes them to servers behind it and returns their responses.",
        slug: "reverse-proxy",
      },
    ],
    chapters: [
      {
        keyword: "Real subject",
        title: "Build the heavy object at startup",
        scene: "eager",
        body: [
          "A report service builds its report store at startup. The store loads the bodies of 50,000 reports (1 KB each) into memory and checksums them. GoF call such an original object, the one a stand-in will represent, the **real subject** (RealSubject).",
          "The recorded runs for this entry built a small Go lab and measured 6 fresh processes per setup. Built at startup, the store took 28.6 ms and 53.0 MB of live heap before a single request (medians).",
          "GoF describe the same problem with a document editor. Large raster images are expensive to create, but opening a document should be fast, and not all images are visible at the same time, so there is no need to create them all up front.",
        ],
        note: {
          kind: "limit",
          text: "A process that never reads a report pays the same cost. What if a stand-in with the store's interface built the store on first use?",
        },
      },
      {
        keyword: "Virtual proxy",
        title: "Put a virtual proxy that builds on first use",
        scene: "virtual",
        body: [
          "A **proxy** is a surrogate or placeholder for another object that controls access to it. It provides the same interface as the real subject, so it can be used wherever the real subject is expected. GoF call a proxy that creates expensive objects on demand a **virtual proxy**.",
          "The lab's Lazy implements the Reports interface and builds the store once, on the first call, with sync.OnceValue. In the recorded run, startup took 0.003 ms with 0.0 MB of heap before requests, and the first Get took 29.0 ms as the heap grew to 53.0 MB. Once the store existed, a call through Lazy cost 2.94 ns more than a direct call.",
          "The Go docs say the function OnceValue returns may be called concurrently and invokes f only once. This entry's Go test sends 64 first calls at once and checks that only one store is built.",
        ],
        note: {
          kind: "cost",
          text: "Startup costs almost nothing now, but the first request pays 29.0 ms. If the proxy decides when a call reaches the real subject, could it also decide whether the call needs to reach it at all?",
        },
      },
      {
        keyword: "Caching proxy",
        title: "Put a caching proxy that answers repeated reads",
        scene: "cache",
        body: [
          "The proxies GoF list as applicable are the remote proxy, virtual proxy, protection proxy and smart reference. A **caching proxy** isn't one of the four; it is the same structure keeping what it read. The lab's Caching keeps a fixed number of rendered reports, dropping the least recently used first.",
          "The recorded run replayed 20,000 requests (a Zipf distribution generated with a fixed seed, not production traffic) over 1,624 of 2,000 reports, 6 times each. Calling the store directly took 12.55 µs per request. With cache sizes 20, 100 and 500 the hit rates were 38.1%, 61.2% and 81.8%, and the time per request 8.05, 4.97 and 2.42 µs (medians).",
          "The lab's Caching reads in the same order as [cache-aside](cache-aside): on a miss, it reads the real subject, adds the result to the cache and returns it. The difference is that the proxy behind the same interface does this, not the calling code.",
        ],
        note: {
          kind: "cost",
          text: "Writes make a cache stale. The lab's Caching drops a report on Delete and, since it can't tell what Purge removed, empties itself after a Purge. A proxy can also stop a call. What if users may do different things?",
        },
      },
      {
        keyword: "Protection proxy",
        title: "Put a protection proxy that checks roles",
        scene: "guard",
        body: [
          "A **protection proxy** controls access to the original object. GoF say protection proxies are useful when objects should have different access rights, and that they check that the caller has the access permissions required to perform a request.",
          "The lab's Guard requires the admin role for Delete and admin or ops for Purge, and writes every call it lets through to an audit log. Of the 6 calls in the recorded run, the viewer's Delete and Purge and the ops user's Delete were denied. Two admin Deletes and one ops Purge went through, leaving 3 audit lines.",
          "A call through Guard cost 0.51 ns more than a direct call. The calling code doesn't change.",
        ],
        note: {
          kind: "limit",
          text: "Yet 180 reports were deleted in the store, and the audit log has 2 Delete lines. Where did the other 178 go?",
        },
      },
      {
        keyword: "Self-invocation",
        title: "Calls that never pass the proxy",
        scene: "bypass",
        body: [
          "The ops user's Purge passes Guard and becomes the store's Purge, which calls the store's own Delete for every old report. Those 178 Deletes never went through Guard, so there was no admin check and no audit line. A proxy sees only the calls made on it.",
          "The Spring docs describe the same effect. Spring AOP is proxy-based, so when the target object calls one of its own methods through this, the call goes to the target, not the proxy, and the advice doesn't run. The first option the docs give is to refactor so that the self-invocation doesn't happen.",
          "withCallLog in the TypeScript example builds the same kind of proxy with JavaScript's Proxy object. In this entry's test, the 1 purge was logged but the 180 deletes inside it were not. MDN notes that a proxy is still another object with a different identity, and that objects with internal slots, like Map, can't be forwarded with an empty handler.",
          "Code that builds the real subject outside the proxy is the same gap. This entry's config example uses ESLint to fail when a file other than reportProxy.ts imports reportStore. In the recorded run it caught 1 static import and 1 import(), and with no-restricted-syntax off the import() went through. The ESLint docs say no-restricted-imports applies to static imports only.",
        ],
        note: {
          kind: "limit",
          text: "A proxy wraps another object behind the same interface, as a decorator does, and shares its name with the reverse proxy. What sets the three apart?",
        },
      },
      {
        keyword: "Proxy and decorator",
        title: "Tell it apart from a decorator and a reverse proxy",
        scene: "compare",
        body: [
          "GoF write that a [decorator](decorator) can be implemented much like a proxy but has a different purpose: a decorator adds responsibilities to an object, whereas a proxy controls access to it. A proxy isn't about attaching or detaching properties dynamically, nor designed for recursive composition; it focuses on one relationship, between the proxy and its subject, which can be expressed statically.",
          "A **remote proxy** is a local representative for an object in a different address space. A gRPC client's stub is a local object that implements the same methods as the service; its methods wrap the parameters in a protocol buffer message, send the request to the server and return the server's response. The gRPC docs don't call the stub a proxy; reading it as a remote proxy is this entry's interpretation.",
          "A **reverse proxy** applies the same idea at the network level. NGINX sends a request to a specified proxied server, fetches the response and sends it back to the client. Go's httputil.ReverseProxy is likewise an HTTP Handler that sends a request to another server and proxies the response back, with the request itself made by the RoundTripper in its Transport field.",
        ],
      },
    ],
  },
};
