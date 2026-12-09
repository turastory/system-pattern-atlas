import type { SceneId } from "@/entities/pattern/catalog/no-timeout/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/no-timeout.tsv
// 수치는 research/verify/no-timeout에서 한 머신으로 기록한 로컬 실행입니다(go test 안의 실제
// net/http 클라이언트와 httptest 서버, grpc-go v1.85.0). 장면의 작업자 타임라인은 같은 수를 내는 가상 시계 모델입니다.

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
        term: "무한 대기",
        gloss: "타임아웃이 없는 호출이 응답하지 않는 상대를 끝없이 기다리는 상태입니다.",
      },
      {
        term: "작업자 풀",
        gloss: "정해진 수의 스레드나 고루틴이 요청을 하나씩 맡아 처리하는 구조입니다.",
      },
      {
        term: "연쇄 장애",
        gloss:
          "한 구성 요소의 장애나 지연이 그것을 기다리는 쪽으로 번져 시스템 전체가 멈추는 장애입니다.",
        slug: "cascading-failure",
      },
      {
        term: "타임아웃",
        gloss: "응답을 기다리는 시간에 상한을 두어 응답이 없을 때 호출을 끝내는 방법입니다.",
        slug: "timeout",
      },
      {
        term: "거짓 타임아웃",
        gloss: "상대가 조금 늦었을 뿐 결국 응답했을 호출을 타임아웃이 먼저 끊는 경우입니다.",
      },
      {
        term: "데드라인 전파",
        gloss:
          "처음 요청에 건 기한을 하위 호출에 그대로 넘겨 호출 트리 전체가 같은 기한을 쓰게 하는 방법입니다.",
        slug: "deadline-propagation",
      },
    ],
    chapters: [
      {
        keyword: "무한 대기",
        title: "기본 클라이언트로 의존성을 부르기",
        scene: "open",
        body: [
          "Go net/http 문서는 Client.Timeout을 이 클라이언트가 보내는 요청의 시간 제한으로 정의하고, 0이면 타임아웃이 없다고 씁니다. http.Get은 DefaultClient.Get을 감싼 함수입니다. 이 항목의 Go 테스트는 http.DefaultClient와 필드를 비운 http.Client{}의 Timeout이 0인지 확인합니다. Python Requests 문서도 타임아웃 값을 명시하지 않으면 요청이 끝나지 않고, 코드가 몇 분 넘게 멈출 수 있다고 씁니다. 응답하지 않는 상대 앞에서 이런 호출은 **무한 대기**에 빠집니다.",
          "이 장면의 수는 go test 안에서 실제 net/http 클라이언트와 httptest 서버로 기록한 로컬 실행입니다. 서버의 /hang은 호출자가 떠날 때까지 응답하지 않습니다. 기본값 그대로의 클라이언트로 호출자 100개가 /hang을 부르자 100개가 모두 진행 중으로 남았고, 서버 연결은 100개 열려 있었습니다. 같은 프로세스의 고루틴은 500개 늘었습니다(go1.26.0에서 호출 하나에 5개).",
        ],
        note: {
          kind: "limit",
          text: "호출자가 그때그때 생기면 기다리는 호출이 쌓이기만 합니다. 서비스가 정해진 수의 작업자로 요청을 처리한다면 어떻게 될까요?",
        },
      },
      {
        keyword: "작업자 풀",
        title: "멈춘 호출이 작업자를 하나씩 붙잡기",
        scene: "pool",
        body: [
          "AWS Builders' Library는 응답을 기다리는 클라이언트가 그 요청에 쓰던 메모리, 스레드, 연결, 임시 포트 같은 자원을 그동안 붙잡는다고 씁니다. 정해진 수의 스레드나 고루틴이 요청을 하나씩 맡는 **작업자 풀**에서는 이 자원이 곧 처리 능력입니다.",
          "작업자 10개가 클라이언트 하나를 나눠 쓰며 요청 200개를 보내고, 다섯 번째마다 /hang으로 보냈습니다. 타임아웃이 없자 이 로컬 실행에서 40개가 응답을 받은 뒤 작업자 10개가 모두 /hang에서 기다렸고, 나머지 150개는 시작도 못 했습니다. 시작하지 못한 150개 중 120개는 바로 응답할 수 있는 요청이었습니다.",
          "Hystrix 문서는 트래픽이 많을 때 하위 의존성 하나가 느려지면 모든 서버의 자원이 몇 초 만에 포화될 수 있다고 씁니다. 이렇게 기다리는 쪽까지 멈추는 장애가 **연쇄 장애**이고, 기다리는 자원이 DB 연결이면 [커넥션 풀 고갈](connection-pool-exhaustion)입니다. Google SRE 책은 기한이 없거나 너무 길면 이미 지나간 짧은 문제가 서버가 재시작할 때까지 자원을 계속 쓸 수 있다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "응답이 영영 오지 않을 수 있는데 작업자는 끝까지 기다립니다. 호출마다 기다림에 상한을 두면 어떨까요? 이 아이디어가 **타임아웃**입니다.",
        },
      },
      {
        keyword: "타임아웃",
        title: "모든 호출에 상한 두기",
        scene: "timeout",
        body: [
          "같은 풀에 Client.Timeout 100ms를 두자 이 로컬 실행에서 요청 200개가 모두 시작했고, 160개는 응답을, 40개는 타임아웃을 받았습니다. 요청마다 context.WithTimeout으로 100ms 기한을 건 실행도 같은 수였습니다. Go 문서에 따르면 Client.Timeout이 지나면 클라이언트는 요청의 컨텍스트가 끝난 것처럼 요청을 취소하고, 요청의 컨텍스트는 연결을 얻고 요청을 보내고 응답 헤더와 본문을 읽는 전체 수명을 다룹니다. 이렇게 기다림에 상한을 두는 것이 **타임아웃**입니다.",
          "호출자 100개 실행에서도 100개가 모두 타임아웃으로 끝났고, 서버에 열린 연결은 0개로 돌아갔습니다. 이 실행의 서버 핸들러는 요청 컨텍스트가 끝나면 돌아가도록 짰기 때문에, 클라이언트가 떠나자 핸들러도 함께 돌아갔습니다.",
        ],
        note: {
          kind: "cost",
          text: "값이 너무 짧으면 결국 응답했을 호출까지 끊는 **거짓 타임아웃**이 납니다. AWS는 받아들일 거짓 타임아웃 비율(예: 0.1%)을 정하고 하위 서비스 지연의 해당 백분위수(p99.9)로 값을 고른다고 씁니다. 끊은 호출을 [재시도](retry)하면 부하가 늘어, [다섯 층이 각자 세 번씩 재시도하면](retry-storm) DB 부하가 243배가 됩니다. 호출이 여러 층을 거치면 층마다 상한을 따로 정해야 할까요?",
        },
      },
      {
        keyword: "데드라인 전파",
        title: "설정으로 기한을 걸고 하위 호출에 넘기기",
        scene: "grpc",
        body: [
          "gRPC 문서는 gRPC가 기본으로 기한을 두지 않아 클라이언트가 사실상 영원히 응답을 기다릴 수 있다며, 클라이언트에 현실적인 기한을 언제나 명시하라고 씁니다. 이 항목의 서비스 설정 예제는 inventory.Inventory의 모든 메서드에 timeout 0.5s를 둡니다. 이 로컬 실행에서 grpc-go v1.85.0은 기한 없는 컨텍스트로 부른 호출을 이 설정으로 DeadlineExceeded로 끝냈고, 설정 없이 부른 호출은 서버가 붙잡는 동안 열려 있었습니다. 단위가 없는 0.5와 500ms를 넣은 사본은 거부했습니다.",
          "Google SRE 책은 하위 서버에 RPC를 보낼 때 기한을 새로 정하지 말고, 스택 위에서 정한 기한을 처음 요청에서 뻗어 나간 RPC 트리 전체가 같은 절대 기한으로 쓰게 하라고 씁니다. 이것이 **데드라인 전파**입니다. gRPC 문서에 따르면 들어온 RPC의 기한을 나가는 RPC로 자동으로 넘기는 기능은 일부 구현에서 지원하고, Java와 Go에서는 기본으로 켜져 있습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Infinite wait",
        gloss: "A call with no timeout waiting forever on a peer that never answers.",
      },
      {
        term: "Worker pool",
        gloss: "A fixed number of threads or goroutines that each take one request at a time.",
      },
      {
        term: "Cascading failure",
        gloss:
          "A failure or slowdown in one component spreads to those waiting on it until the whole system stops.",
        slug: "cascading-failure",
      },
      {
        term: "Timeout",
        gloss:
          "An upper bound on how long a caller waits for a reply, which ends a call that gets none.",
        slug: "timeout",
      },
      {
        term: "False timeout",
        gloss:
          "A timeout that cuts off a call whose peer was only a little slow and would have answered.",
      },
      {
        term: "Deadline propagation",
        gloss:
          "Passing the original request's deadline on to downstream calls so the whole call tree shares it.",
        slug: "deadline-propagation",
      },
    ],
    chapters: [
      {
        keyword: "Infinite wait",
        title: "Call a dependency with the default client",
        scene: "open",
        body: [
          "The Go net/http docs define Client.Timeout as a time limit for requests made by the client and say that a Timeout of zero means no timeout. http.Get is a wrapper around DefaultClient.Get. This entry's Go test checks that http.DefaultClient and an empty http.Client{} have Timeout 0. The Python Requests docs likewise say that requests do not time out unless a timeout value is set explicitly, and that without one your code may hang for minutes or more. Facing a peer that never answers, such a call falls into an **infinite wait**.",
          "The numbers in this scene are a local run recorded inside go test with a real net/http client and an httptest server. The server's /hang answers only when the caller leaves. With 100 callers calling /hang through a client left at the defaults, all 100 stayed in flight and the server had 100 connections open. Goroutines in the process grew by 500 (5 per call on go1.26.0).",
        ],
        note: {
          kind: "limit",
          text: "When callers come and go, waiting calls just pile up. What if the service handles requests with a fixed number of workers?",
        },
      },
      {
        keyword: "Worker pool",
        title: "Each hung call holds a worker",
        scene: "pool",
        body: [
          "The AWS Builders' Library writes that a client waiting for a response holds on to the resources it was using for that request, such as memory, threads, connections and ephemeral ports. In a **worker pool**, where a fixed number of threads or goroutines each take one request at a time, those resources are the capacity.",
          "Ten workers shared one client to send 200 requests, every fifth to /hang. With no timeout, in this local run 40 got an answer, then all 10 workers waited on /hang and the other 150 never started. Of those 150, 120 were requests that would have been answered at once.",
          "The Hystrix documentation writes that with high-volume traffic, a single backend dependency becoming latent can cause all resources to become saturated in seconds on all servers. A failure that stops the waiting side too is a **cascading failure**; when the resource held is a database connection, it is [connection pool exhaustion](connection-pool-exhaustion). The Google SRE book writes that no deadline or an extremely high one lets short-term problems that have long since passed keep consuming server resources until the server restarts.",
        ],
        note: {
          kind: "limit",
          text: "The answer may never come, yet the worker waits to the end. What if every call had an upper bound on its wait? That is the idea of a **timeout**.",
        },
      },
      {
        keyword: "Timeout",
        title: "Bound every call",
        scene: "timeout",
        body: [
          "With Client.Timeout 100 ms on the same pool, in this local run all 200 requests started: 160 got an answer and 40 timed out. A run that gave each request a 100 ms deadline with context.WithTimeout had the same counts. Per the Go docs, when Client.Timeout passes the client cancels the request as if its context ended, and for an outgoing request the context controls its entire lifetime: obtaining a connection, sending the request, and reading the response headers and body. Bounding the wait this way is a **timeout**.",
          "In the run with 100 callers, all 100 ended with a timeout and the server's open connections went back to 0. The handlers in this run were written to return when their request context ends, so they returned once the client left.",
        ],
        note: {
          kind: "cost",
          text: "A value too short cuts off calls that would have answered: a **false timeout**. AWS writes that it chooses an acceptable rate of false timeouts (such as 0.1%) and uses the matching latency percentile of the downstream service (p99.9). [Retrying](retry) the calls it cuts adds load: [if each of five layers retries three times](retry-storm), the load on the database grows 243 times. When a call passes through several layers, does each layer need its own bound?",
        },
      },
      {
        keyword: "Deadline propagation",
        title: "Set a deadline in config and pass it downstream",
        scene: "grpc",
        body: [
          "The gRPC docs write that by default gRPC does not set a deadline, so a client may end up waiting for a response effectively forever, and that you should always explicitly set a realistic deadline in your clients. This entry's service config example sets timeout 0.5s on every method of inventory.Inventory. In this local run grpc-go v1.85.0 ended a call made with a context that had no deadline as DeadlineExceeded under this config, while a call made without the config stayed open as long as the server held it. Copies with 0.5 without a unit and with 500ms were rejected.",
          "The Google SRE book writes that rather than inventing a deadline when sending RPCs to backends, servers should let the tree of RPCs from an initial request share the same absolute deadline, set high in the stack. That is **deadline propagation**. Per the gRPC docs, automatically propagating the deadline from an incoming RPC to an outgoing one is supported by some implementations and is on by default in Java and Go.",
        ],
      },
    ],
  },
};
