import type { SceneId } from "@/entities/pattern/catalog/synchronous-chain/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/synchronous-chain.tsv
// 수치는 research/verify/synchronous-chain에서 go test로 돌린 시뮬레이션 기록입니다
// (시드 1, 실행마다 요청 100,000개, 가상 시계). 장면은 홉의 결과를 정해 둔 요청 하나를 같은 모델로 돌립니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The scene the chapter's animation plays. */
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
        term: "동기 호출",
        gloss: "요청을 보내고 응답이 올 때까지 기다린 뒤에야 다음 일을 하는 호출입니다.",
      },
      {
        term: "동기 호출 사슬",
        gloss:
          "요청 하나에 답하려고 서비스가 다른 서비스를 동기로 부르고, 그 서비스가 또 다른 서비스를 부르는 구조입니다.",
      },
      {
        term: "꼬리 지연 증폭",
        gloss:
          "요청이 여러 호출을 기다릴수록 드문 느린 호출이 요청 전체의 높은 백분위 지연이 되는 현상입니다.",
        slug: "tail-latency-amplification",
      },
      {
        term: "병렬 팬아웃",
        gloss: "필요한 서비스들을 한꺼번에 부르고 가장 늦은 응답까지 기다리는 방식입니다.",
      },
      {
        term: "비동기 메시징",
        gloss:
          "메시지를 브로커에 넣고 바로 다음 일을 하며, 받는 쪽은 나중에 메시지를 처리하는 통신입니다.",
      },
      {
        term: "최종 일관성",
        gloss:
          "객체에 새 쓰기가 없으면 결국 모든 접근이 마지막으로 쓴 값을 돌려준다는 보장으로, 그 전에는 옛 값을 볼 수 있습니다.",
        slug: "eventual-consistency",
      },
    ],
    chapters: [
      {
        keyword: "동기 호출",
        title: "요청 안에서 다른 서비스를 부르고 기다리기",
        scene: "one",
        body: [
          "Microsoft의 .NET 마이크로서비스 가이드는 HTTP를 동기 프로토콜로 분류합니다. 클라이언트는 요청을 보내고 응답을 기다리며, 클라이언트 코드는 HTTP 응답을 받아야 작업을 이어 갑니다. 스레드를 막지 않는 비동기 코드로 불러도 프로토콜이 동기라는 점은 같습니다. 이런 호출이 **동기 호출**입니다.",
          "이 장면과 수치는 go test 안에서 돌린 시뮬레이션입니다. 서비스는 호출의 99.9%에 성공하고, 한 번에 5~7ms 일하며, 호출의 0.4%는 100ms 더 걸립니다. 서비스 하나에 요청 100,000개를 보내자 이 시뮬레이션에서 99.89%가 성공했고, 응답 시간 중앙값(p50)은 6.00ms, 99번째 백분위수(p99)는 6.99ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 서비스가 답하려면 다른 서비스의 데이터가 필요하고, 그 서비스도 또 다른 서비스를 불러야 한다면 어떨까요?",
        },
      },
      {
        keyword: "동기 호출 사슬",
        title: "사슬이 길수록 곱으로 떨어지는 가용성",
        scene: "chain",
        body: [
          "같은 가이드는 클라이언트 요청을 처리하는 동안 마이크로서비스 사이에 요청의 사슬이 생기는 동기 통신을 안티패턴이라고 부릅니다. 클라이언트에 답하려고 다른 마이크로서비스에 HTTP 요청을 보내야 한다면 일부 서비스가 실패할 때 회복력이 없는 구조라고 씁니다. 이 구조가 **동기 호출 사슬**입니다.",
          "사슬에서는 모든 단계가 성공해야 요청이 성공합니다. 이 시뮬레이션에서 서비스 2개, 4개, 8개를 거친 요청의 성공률은 99.79%, 99.56%, 99.16%였습니다. 0.999를 k번 곱한 값인 99.80%, 99.60%, 99.20%와 거의 같습니다. Netflix의 Hystrix 문서는 가용성 99.99%인 서비스 30개에 의존하는 애플리케이션의 가용성이 99.7%가 되고, 요청 10억 개 중 300만 개가 실패하며, 한 달에 2시간 넘게 멈춘다고 계산합니다.",
        ],
        note: {
          kind: "limit",
          text: "곱해지는 것은 실패만이 아닙니다. 사슬 중간의 한 서비스가 느리면 요청 전체는 어떻게 될까요?",
        },
      },
      {
        keyword: "꼬리 지연 증폭",
        title: "느린 호출 하나가 요청 전체를 늦추기",
        scene: "tail",
        body: [
          "Microsoft 가이드는 HTTP 요청 사슬에서는 사슬의 서비스 하나가 잘 동작하지 않는 순간 성능이 함께 나빠지고, 동기 의존을 더할수록 클라이언트가 받는 전체 응답 시간이 나빠진다고 씁니다.",
          "이 시뮬레이션에서 p50은 서비스 1개에 6.00ms, 8개에 48.07ms로 단계 수만큼 늘었습니다. p99는 6.99ms, 13.86ms, 123.54ms, 148.81ms였습니다. 단계마다 0.4%인 느린 호출이 단계가 늘수록 요청 하나에 섞일 확률이 커져, 서비스 4개와 8개에서는 p99에 100ms가 더해졌습니다. 드문 느린 호출이 요청 전체의 높은 백분위가 되는 이 현상이 **꼬리 지연 증폭**입니다.",
          "느린 서비스는 기다리는 쪽의 자원도 묶습니다. Hystrix 문서는 트래픽이 많을 때 하위 의존성 하나가 느려지면 모든 서버의 자원이 몇 초 만에 포화될 수 있다고 씁니다. 이렇게 번지는 장애가 [연쇄 장애](cascading-failure)입니다.",
        ],
        note: {
          kind: "limit",
          text: "서비스들을 줄 세우지 않고 한꺼번에 부르면 기다리는 시간이 줄지 않을까요? 이 아이디어가 **병렬 팬아웃**입니다.",
        },
      },
      {
        keyword: "병렬 팬아웃",
        title: "기다리는 서비스들을 한꺼번에 부르기",
        scene: "fanout",
        body: [
          "진입 서비스가 나머지 7개를 동시에 부르고 모두의 응답을 기다리면, 요청의 시간은 진입 서비스의 시간에 가장 늦은 응답의 시간을 더한 값이 됩니다. 이것이 **병렬 팬아웃**입니다.",
          "이 시뮬레이션에서 서비스 8개의 p50은 사슬 48.07ms에서 팬아웃 12.78ms로 줄었습니다. p99는 148.81ms에서 112.52ms로 덜 줄었습니다. 7개 중 하나만 느려도 그 응답을 기다리기 때문입니다. 성공률은 둘 다 99.16%로 같았습니다. 모든 서비스가 성공해야 답할 수 있다는 조건은 그대로이기 때문입니다.",
        ],
        note: {
          kind: "limit",
          text: "팬아웃은 기다리는 시간을 줄이지만, 요청은 여전히 서비스 8개가 모두 살아 있어야 성공합니다. 응답하기 전에 기다려야 하는 서비스 자체를 줄이면 어떨까요?",
        },
      },
      {
        keyword: "비동기 메시징",
        title: "메시지로 넘기고 먼저 답하기",
        scene: "async",
        body: [
          "Microsoft 가이드는 다른 마이크로서비스에 추가 작업을 시켜야 하면 가능한 한 원래 요청과 응답 안에서 동기로 하지 말고, 비동기 메시징이나 통합 이벤트, 큐로 하라고 권합니다. 다른 서비스가 가진 데이터가 필요하면 동기로 묻지 말고, 필요한 속성만 통합 이벤트로 복제해 **최종 일관성**으로 맞추라고 씁니다. 예제 애플리케이션 eShopOnContainers의 Ordering 서비스는 identity-api의 User를 부르지 않고, 필요한 속성만 Buyer로 저장합니다.",
          "microservices.io는 **비동기 메시징**의 이점으로, 브로커가 소비자가 처리할 수 있을 때까지 메시지를 버퍼에 담아 두어 가용성이 높아진다는 점을 듭니다. 이 시뮬레이션에서 진입 서비스와 브로커만 거쳐 답하자 서비스 8개가 관여해도 응답 성공률은 99.80%, 응답 p99는 13.87ms였습니다. 0.999의 제곱이 99.80%입니다. 나머지 일곱 단계는 소비자가 나중에 처리했고, 실패한 단계는 1초 뒤 다시 시도했습니다. 소비자가 끝나는 시점은 응답 뒤 p99 143.98ms였고, 714개 요청은 재시도를 거쳐 최대 2,054.00ms 뒤에 끝났습니다.",
        ],
        note: {
          kind: "cost",
          text: "microservices.io는 브로커도 가용성이 높아야 하고 요청-응답형 통신이 더 복잡해진다고 씁니다. 소비자가 끝나기 전까지 다른 서비스는 옛 데이터를 봅니다. 응답에 하위 서비스의 결과가 꼭 들어가야 하는 호출은 사슬로 남고, 그런 호출에는 [타임아웃](timeout)과 [데드라인 전파](deadline-propagation)로 기다림에 상한을 둡니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Synchronous call",
        gloss: "A call whose caller sends a request and waits for the response before it goes on.",
      },
      {
        term: "Synchronous call chain",
        gloss:
          "To answer one request, a service calls another synchronously, which calls another, and so on.",
      },
      {
        term: "Tail latency amplification",
        gloss:
          "The more calls a request waits on, the more often a rare slow call becomes the request's high-percentile latency.",
        slug: "tail-latency-amplification",
      },
      {
        term: "Parallel fan-out",
        gloss:
          "Calling the services a request needs all at once and waiting for the slowest reply.",
      },
      {
        term: "Asynchronous messaging",
        gloss:
          "Putting a message on a broker and moving on; the receiver processes the message later.",
      },
      {
        term: "Eventual consistency",
        gloss:
          "A guarantee that if no new updates are made to an object, eventually all accesses return the last updated value; before that, a read may see an old one.",
        slug: "eventual-consistency",
      },
    ],
    chapters: [
      {
        keyword: "Synchronous call",
        title: "Call another service inside a request and wait",
        scene: "one",
        body: [
          "Microsoft's .NET microservices guide classes HTTP as a synchronous protocol. The client sends a request and waits for a response from the service, and the client code can only continue its task when it receives the HTTP server response. Calling it from asynchronous code that does not block a thread does not change that the protocol is synchronous. Such a call is a **synchronous call**.",
          "This scene and its numbers are a simulation run inside go test. A service succeeds on 99.9% of calls, works 5 to 7 ms per call, and 0.4% of calls take 100 ms longer. With 100,000 requests to one service, in this simulation 99.89% succeeded, the median response time (p50) was 6.00 ms and the 99th percentile (p99) 6.99 ms.",
        ],
        note: {
          kind: "limit",
          text: "What if this service needs another service's data to answer, and that service in turn calls yet another?",
        },
      },
      {
        keyword: "Synchronous call chain",
        title: "Availability falls as a product along the chain",
        scene: "chain",
        body: [
          "The same guide calls it an anti-pattern when synchronous communication creates a chain of requests between microservices while serving the client request. If a microservice needs to call other microservices to provide a response to a client, it writes, you have an architecture that won't be resilient when some microservices fail. That structure is a **synchronous call chain**.",
          "In a chain, the request succeeds only if every step does. In this simulation requests through 2, 4 and 8 services succeeded 99.79%, 99.56% and 99.16% of the time, close to 0.999 multiplied k times: 99.80%, 99.60% and 99.20%. Netflix's Hystrix documentation works out that an application depending on 30 services with 99.99% uptime each gets 99.7% uptime: 3,000,000 failures in 1 billion requests and more than 2 hours of downtime a month.",
        ],
        note: {
          kind: "limit",
          text: "Failures are not the only thing that multiplies. What happens to the whole request when one service in the middle is slow?",
        },
      },
      {
        keyword: "Tail latency amplification",
        title: "One slow call delays the whole request",
        scene: "tail",
        body: [
          "The Microsoft guide writes that with HTTP request chains, performance is impacted as soon as one of the services in the chain isn't performing well, and that the more synchronous dependencies you add, the worse the overall response time gets for the client.",
          "In this simulation p50 grew with the number of steps, from 6.00 ms for 1 service to 48.07 ms for 8. p99 was 6.99 ms, 13.86 ms, 123.54 ms and 148.81 ms. With more steps, the 0.4% of slow calls per step is more likely to land in a given request, so with 4 and 8 services p99 carried an extra 100 ms. A rare slow call becoming the request's high percentile is **tail latency amplification**.",
          "A slow service also ties up the resources of those waiting on it. The Hystrix documentation writes that with high-volume traffic, a single backend dependency becoming latent can cause all resources to become saturated in seconds on all servers. A failure that spreads this way is a [cascading failure](cascading-failure).",
        ],
        note: {
          kind: "limit",
          text: "If the services were called all at once instead of in a line, wouldn't the wait be shorter? That is the idea of a **parallel fan-out**.",
        },
      },
      {
        keyword: "Parallel fan-out",
        title: "Call the services you wait on all at once",
        scene: "fanout",
        body: [
          "When the entry service calls the other 7 at the same time and waits for all of them, a request takes the entry service's time plus the slowest reply's. That is a **parallel fan-out**.",
          "In this simulation p50 for 8 services fell from 48.07 ms in the chain to 12.78 ms in the fan-out. p99 fell less, from 148.81 ms to 112.52 ms, because one slow service among the 7 is enough to make the request wait. The success rate was 99.16% for both, because every service must still succeed before there is an answer.",
        ],
        note: {
          kind: "limit",
          text: "A fan-out shortens the wait, but the request still succeeds only if all 8 services are up. What if fewer services had to answer before the client does?",
        },
      },
      {
        keyword: "Asynchronous messaging",
        title: "Hand off with a message and answer first",
        scene: "async",
        body: [
          "The Microsoft guide advises that if a microservice needs to raise an additional action in another microservice, it should, if possible, not perform that action synchronously as part of the original request and reply, but asynchronously, using asynchronous messaging or integration events or queues. If it needs data owned by other microservices, it should not rely on synchronous requests but replicate only the attributes it needs through integration events, using **eventual consistency**. In the eShopOnContainers sample, the Ordering service stores what it needs as a Buyer instead of calling identity-api for the User.",
          "microservices.io lists improved availability among the benefits of **asynchronous messaging**, since the message broker buffers messages until the consumer is able to process them. In this simulation, answering after the entry service and the broker alone gave a 99.80% answer success rate and a 13.87 ms answer p99, though 8 services took part. 0.999 squared is 99.80%. Consumers did the other seven steps later and tried a failed step again after 1 s. They finished at p99 143.98 ms after the answer, and 714 requests went through a retry and finished up to 2,054.00 ms after it.",
        ],
        note: {
          kind: "cost",
          text: "microservices.io notes that the message broker must be highly available and that request/reply-style communication is more complex. Until the consumers finish, other services see old data. A call whose answer must contain a downstream result stays a chain; such calls bound their wait with a [timeout](timeout) and [deadline propagation](deadline-propagation).",
        },
      },
    ],
  },
};
