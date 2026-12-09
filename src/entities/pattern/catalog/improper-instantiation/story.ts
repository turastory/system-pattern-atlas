import type { SceneId } from "@/entities/pattern/catalog/improper-instantiation/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/improper-instantiation.tsv
// 수치는 research/verify/improper-instantiation에서 한 머신으로 기록한 로컬 실행입니다
// (Apple M4 Pro, go1.26.0, 127.0.0.1의 httptest 서버, netstat, go test -bench).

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
        term: "요청마다 새 클라이언트",
        gloss:
          "한 번 만들어 공유해야 할 클라이언트를 요청을 처리할 때마다 새로 만드는 코드로, 이 안티패턴의 흔한 모양입니다.",
      },
      {
        term: "TIME_WAIT",
        gloss:
          "연결을 먼저 닫은 쪽의 TCP 소켓이 닫힌 뒤에도 최대 세그먼트 수명(MSL)의 두 배 동안 머무는 상태입니다.",
      },
      {
        term: "TLS 핸드셰이크",
        gloss: "TLS 연결을 열 때 암호화 방식과 키를 정하는 교환으로, 새 연결마다 치릅니다.",
        slug: "tls-handshake",
      },
      {
        term: "싱글턴",
        gloss:
          "클래스의 인스턴스를 하나로 제한하고 어디서나 그 인스턴스에 접근하게 하는 패턴입니다.",
        slug: "singleton",
      },
      {
        term: "MaxIdleConnsPerHost",
        gloss: "Go http.Transport가 호스트마다 남겨 두는 유휴 연결의 최대 수로, 기본값은 2입니다.",
      },
      {
        term: "커넥션 풀",
        gloss:
          "열어 둔 연결을 요청마다 빌려 쓰고 돌려주어 새 연결을 여는 비용을 줄이는 방법입니다.",
        slug: "connection-pooling",
      },
    ],
    chapters: [
      {
        keyword: "요청마다 새 클라이언트",
        title: "요청마다 클라이언트를 새로 만들기",
        scene: "perRequest",
        body: [
          "Azure 아키텍처 센터는 한 번 만들어 공유하도록 설계된 클래스의 인스턴스를 계속 새로 만드는 것을 부적절한 인스턴스 생성 안티패턴이라 부르고, HttpClient, ServiceBusClient, CosmosClient, Redis의 ConnectionMultiplexer를 예로 듭니다. 가장 흔한 모양이 **요청마다 새 클라이언트**를 만드는 코드입니다.",
          "Go net/http 문서는 Client의 Transport가 캐시한 TCP 연결 같은 내부 상태를 가지므로 필요할 때마다 만들지 말고 재사용하라고 씁니다. 127.0.0.1의 테스트 서버에 GET 요청 1,000개를 차례로 보내며 요청마다 새 http.Client와 Transport를 만들자, 기록한 로컬 실행에서 서버가 새 연결 1,000개를 받았습니다. 끝난 뒤에도 1,000개가 모두 열려 있었고 고루틴은 3,000개 늘었습니다. Transport의 IdleConnTimeout은 0이면 제한이 없어, 새로 만든 Transport는 유휴 연결을 스스로 닫지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "버려진 클라이언트마다 연결 하나와 고루틴이 남습니다. 요청이 끝날 때 유휴 연결을 닫으면 해결될까요?",
        },
      },
      {
        keyword: "TIME_WAIT",
        title: "닫아도 남는 소켓",
        scene: "closed",
        body: [
          "요청마다 만든 클라이언트를 쓰고 나서 CloseIdleConnections로 유휴 연결을 닫게 했습니다. 기록한 로컬 실행에서 끝난 뒤 열린 연결은 0개, 늘어난 고루틴도 0개였지만 새 연결은 여전히 1,000개였습니다. 실행 직후 netstat에는 서버로 향한 클라이언트 쪽 소켓 1,000개가 **TIME_WAIT**에 있었습니다.",
          "RFC 9293은 연결을 먼저 닫은 쪽이 최대 세그먼트 수명(MSL)의 두 배 동안 TIME_WAIT에 머물러야 한다고 정합니다. 이 머신의 net.inet.tcp.msl은 15,000ms였습니다. .NET 문서는 요청마다 클라이언트를 만들고 버리면 요청률이 높을 때 운영체제의 사용 가능한 포트가 고갈될 수 있다고 쓰고, Azure는 부하가 높으면 웹 서버의 소켓이 고갈되어 SocketException이 날 수 있다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "연결을 닫아도 요청마다 새 연결을 여는 일은 그대로입니다. 새 연결에는 무엇이 드는지 재 보면 어떨까요?",
        },
      },
      {
        keyword: "TLS 핸드셰이크",
        title: "요청마다 핸드셰이크 치르기",
        scene: "tls",
        body: [
          "go test -bench로 요청 하나를 보내는 비용을 쟀습니다. 기록한 로컬 실행에서 평문 HTTP는 요청마다 새 클라이언트가 136µs, 공유 클라이언트가 51µs였습니다. httptest의 TLS 서버로 바꾸자 요청마다 새 클라이언트는 1.52ms, 공유 클라이언트는 54µs였습니다. 새 연결마다 **TLS 핸드셰이크**를 치르기 때문입니다.",
          "메모리 할당도 요청 하나에 TLS에서 931번과 67번, 142,179바이트와 5,986바이트로 차이가 났습니다. 모두 한 머신의 루프백에서 잰 값이고, 네트워크 왕복 시간은 들어 있지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "연결을 여는 비용은 요청마다 치를 필요가 없습니다. 클라이언트를 하나만 만들어 모든 요청이 나눠 쓰면 어떨까요?",
        },
      },
      {
        keyword: "싱글턴",
        title: "클라이언트 하나를 만들어 나눠 쓰기",
        scene: "shared",
        body: [
          "Azure는 외부 자원을 감싼 클래스가 공유할 수 있고 스레드 안전하면 공유하는 **싱글턴** 인스턴스나 재사용할 인스턴스 풀을 만들라고 씁니다. Go 문서는 Client와 Transport가 여러 고루틴에서 함께 써도 안전하다고 씁니다. AWS Lambda와 Cloud Run functions 문서도 SDK 클라이언트와 네트워크 연결을 핸들러 밖이나 전역 범위에 만들어 다음 호출에서 재사용하라고 권합니다.",
          "시작할 때 클라이언트 하나를 만들어 요청 1,000개가 나눠 쓰자 기록한 로컬 실행에서 새 연결은 1개, 끝난 뒤 열린 연결도 1개, 늘어난 고루틴은 3개였습니다. 만든 클라이언트는 전역 변수로 두기보다 쓰는 쪽에 넘기면 테스트에서 바꾸기 쉽습니다. 이 방식은 [의존성 주입](dependency-injection)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "요청이 한 번에 하나라면 연결 하나로 충분합니다. 여러 고루틴이 동시에 요청하면 어떨까요?",
        },
      },
      {
        keyword: "MaxIdleConnsPerHost",
        title: "동시 요청만큼 유휴 연결 남기기",
        scene: "concurrent",
        body: [
          "고루틴 50개가 공유 클라이언트로 요청 20개씩, 모두 1,000개를 보내게 했습니다. Go Transport는 호스트마다 **MaxIdleConnsPerHost**개의 유휴 연결만 남기고, 0이면 기본값 2를 씁니다. 기록한 로컬 실행 5번에서 새 연결은 121개에서 262개였습니다. 남길 자리가 없는 연결을 닫고 다음 요청에 다시 열기 때문입니다.",
          "MaxIdleConnsPerHost를 64로 늘리자 새 연결은 5번 중 4번이 50개, 한 번은 61개였습니다. 고루틴 수보다 많이 연 실행도 있었습니다. 클라이언트 하나가 연결을 모아 두고 빌려 주는 것이 **커넥션 풀**이고, 응답 뒤에도 연결을 열어 두는 동작은 [HTTP 연결 재사용](http-keep-alive)에서 다룹니다.",
        ],
        note: {
          kind: "cost",
          text: "오래 사는 클라이언트는 연결도 오래 씁니다. .NET 문서는 클라이언트가 연결을 만들 때만 DNS를 확인해 DNS 변경을 따르지 못한다고 보고 PooledConnectionLifetime으로 연결 수명을 제한하라고 씁니다. Azure는 공유 객체의 속성을 바꾸면 경합이 생길 수 있고, 데이터베이스 연결처럼 귀한 자원은 붙잡아 두지 말라고 씁니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "A new client per request",
        gloss:
          "Code that builds, for every request it handles, a client meant to be created once and shared: the common shape of this antipattern.",
      },
      {
        term: "TIME_WAIT",
        gloss:
          "The state in which the TCP socket of the side that closed first lingers after the close, for twice the maximum segment lifetime (MSL).",
      },
      {
        term: "TLS handshake",
        gloss:
          "The exchange that settles the cipher and keys when a TLS connection opens; every new connection pays it.",
        slug: "tls-handshake",
      },
      {
        term: "Singleton",
        gloss:
          "A pattern that keeps a class to one instance and gives a global point of access to it.",
        slug: "singleton",
      },
      {
        term: "MaxIdleConnsPerHost",
        gloss: "The most idle connections a Go http.Transport keeps per host; the default is 2.",
      },
      {
        term: "Connection pool",
        gloss:
          "Open connections lent to each request and given back, so requests skip the cost of a new one.",
        slug: "connection-pooling",
      },
    ],
    chapters: [
      {
        keyword: "A new client per request",
        title: "Build a new client for every request",
        scene: "perRequest",
        body: [
          "The Azure Architecture Center calls continually creating new instances of a class that is meant to be created once and then shared the Improper Instantiation antipattern, and names HttpClient, ServiceBusClient, CosmosClient and the Redis ConnectionMultiplexer. Its most common shape is code that builds **a new client per request**.",
          "The Go net/http docs say that a Client's Transport typically has internal state (cached TCP connections), so Clients should be reused instead of created as needed. Sending 1,000 GET requests one after another to a test server on 127.0.0.1 with a new http.Client and Transport for each, the server accepted 1,000 new connections in the recorded local run. Afterwards all 1,000 were still open and goroutines had grown by 3,000. A Transport's IdleConnTimeout of zero means no limit, so a newly built Transport never closes its idle connection by itself.",
        ],
        note: {
          kind: "limit",
          text: "Each abandoned client leaves a connection and goroutines behind. Is it fixed by closing the idle connection when the request ends?",
        },
      },
      {
        keyword: "TIME_WAIT",
        title: "Sockets that stay after the close",
        scene: "closed",
        body: [
          "Each per-request client now closes its idle connection with CloseIdleConnections after use. In the recorded local run no connection was left open and no goroutine was added, but there were still 1,000 new connections. Right after the run netstat showed 1,000 client-side sockets to the server in **TIME_WAIT**.",
          "RFC 9293 says the side that closes a connection actively must linger in TIME-WAIT for twice the maximum segment lifetime (MSL). This machine's net.inet.tcp.msl was 15,000 ms. The .NET docs write that creating and disposing a client per request can exhaust the operating system's available ports when the request rate is high, and Azure writes that under heavy load the web server might exhaust the available sockets, resulting in SocketException errors.",
        ],
        note: {
          kind: "limit",
          text: "Closing the connection still opens a new one for every request. What does a new connection cost?",
        },
      },
      {
        keyword: "TLS handshake",
        title: "Pay a handshake on every request",
        scene: "tls",
        body: [
          "go test -bench measured the cost of one request. In the recorded local run plain HTTP took 136 µs with a new client per request and 51 µs with a shared client. Against httptest's TLS server a new client per request took 1.52 ms and a shared client 54 µs, because every new connection pays a **TLS handshake**.",
          "Allocations per request over TLS were 931 against 67, and 142,179 bytes against 5,986. These are loopback numbers on one machine, with no network round-trip time in them.",
        ],
        note: {
          kind: "limit",
          text: "Opening a connection does not have to be paid per request. What if one client were built and every request shared it?",
        },
      },
      {
        keyword: "Singleton",
        title: "Build one client and share it",
        scene: "shared",
        body: [
          "Azure writes that if the class that wraps the external resource is shareable and thread-safe, you create a shared **singleton** instance or a pool of reusable instances. The Go docs say Clients and Transports are safe for concurrent use by multiple goroutines. The AWS Lambda and Cloud Run functions docs also advise creating SDK clients and network connections outside the handler or in global scope so later invocations reuse them.",
          "With one client built at startup and shared by all 1,000 requests, the recorded local run had 1 new connection, 1 still open afterwards and 3 added goroutines. Passing the client to the code that uses it, instead of keeping it in a global variable, makes it easy to swap in tests; that is [dependency injection](dependency-injection).",
        ],
        note: {
          kind: "limit",
          text: "One request at a time needs one connection. What about many goroutines calling at once?",
        },
      },
      {
        keyword: "MaxIdleConnsPerHost",
        title: "Keep as many idle connections as concurrent requests",
        scene: "concurrent",
        body: [
          "Fifty goroutines now send 20 requests each, 1,000 in all, through the shared client. A Go Transport keeps only **MaxIdleConnsPerHost** idle connections per host, and uses the default of 2 when it is zero. In five recorded local runs there were 121 to 262 new connections: connections without an idle slot were closed and opened again for the next request.",
          "With MaxIdleConnsPerHost at 64 there were 50 new connections in four of five runs and 61 in one. One run opened more connections than there were goroutines. One client keeping connections and lending them out is a **connection pool**; keeping a connection open after the response is covered in [HTTP keep-alive](http-keep-alive).",
        ],
        note: {
          kind: "cost",
          text: "A long-lived client keeps its connections a long time. The .NET docs note that the client resolves DNS only when it creates a connection, so it misses DNS changes, and advise capping connection lifetime with PooledConnectionLifetime. Azure warns that setting properties on shared objects can lead to race conditions, and that scarce resources such as database connections should not be held onto.",
        },
      },
    ],
  },
};
