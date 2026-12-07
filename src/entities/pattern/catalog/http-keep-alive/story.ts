import type { SceneId } from "@/entities/pattern/catalog/http-keep-alive/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/http-keep-alive.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/http-keep-alive에서 한 머신의 Docker로 기록한 로컬 실행입니다.
// 운영 트래픽이 아니라, netem으로 루프백 왕복을 50ms로 늘린 컨테이너 안의 Go 클라이언트와 백엔드,
// 같은 네트워크 네임스페이스의 nginx 1.30.8로 만든 실행입니다.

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
        term: "지속 연결",
        gloss: "응답이 끝난 뒤에도 닫지 않고 다음 요청과 응답을 실어 나르는 연결입니다.",
      },
      {
        term: "연결 풀",
        gloss: "다 쓴 연결을 호스트별로 유휴 상태로 모아 두었다가 다음 요청에 빌려주는 곳입니다.",
        slug: "connection-pooling",
      },
      {
        term: "업스트림 keepalive",
        gloss: "프록시가 백엔드와 맺은 유휴 연결을 캐시에 남겨 다음 요청에 다시 쓰는 설정입니다.",
      },
      {
        term: "유휴 타임아웃",
        gloss: "요청 없이 쉬는 연결을 얼마나 기다린 뒤 닫을지 정하는 시간입니다.",
      },
      {
        term: "keepalive_requests",
        gloss: "nginx에서 연결 하나로 처리할 요청 수의 상한입니다. 다 차면 연결을 닫습니다.",
      },
    ],
    chapters: [
      {
        keyword: "핸드셰이크 왕복",
        title: "요청마다 새 연결 열기",
        scene: "new",
        body: [
          "연결을 요청마다 새로 열면 요청을 보내기 전에 [TCP 핸드셰이크](tcp-handshake)로 한 번 왕복합니다. HTTPS라면 [TLS 핸드셰이크](tls-handshake)로 암호 키를 정한 뒤에야 HTTP 메시지가 오갑니다.",
          "이 페이지의 장면은 운영 트래픽이 아니라 한 머신의 Docker에서 기록한 로컬 실행입니다. netem이 루프백의 패킷마다 25ms를 더해 왕복이 50ms입니다. Go 클라이언트가 이 페이지의 Go 백엔드에 GET 20개를 하나씩 보냈습니다.",
          "요청마다 새 연결을 열자 지연 중앙값은 HTTP 102ms, HTTPS(TLS 1.3) 154ms였습니다. 백엔드는 두 실행에서 연결을 20개씩 받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "응답 한 번을 받으려고 왕복을 두세 번 냅니다. 응답이 끝난 연결을 닫지 않고 다음 요청에 쓰면 어떨까요? 이것이 **지속 연결**입니다.",
        },
      },
      {
        keyword: "지속 연결",
        title: "응답 뒤에도 연결을 열어 두기",
        scene: "reuse",
        body: [
          "RFC 9112에서 HTTP/1.1은 **지속 연결**이 기본입니다. 어느 쪽도 Connection 헤더로 close를 보내지 않으면 응답 뒤에도 연결이 남고, 클라이언트는 그 연결로 다음 요청을 보냅니다. HTTP/1.0은 keep-alive 옵션을 따로 주고받아야 연결을 유지했습니다.",
          "같은 GET 20개를 연결 하나로 보냈습니다. 첫 요청만 연결을 열어 HTTP 102ms, HTTPS 157ms가 걸렸고, 나머지 19개의 지연 중앙값은 둘 다 51ms였습니다. 백엔드는 연결 1개만 받았습니다.",
          "Go 클라이언트는 응답 본문을 닫아야 그 연결을 다시 씁니다. 문서는 본문을 끝까지 읽고 닫지 않으면 keep-alive 연결을 재사용하지 못할 수 있다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "요청을 하나씩 보낼 때는 연결 하나로 충분합니다. 동시에 보내는 요청이 많으면 연결도 여러 개 필요합니다. 다 쓴 연결은 어디에 몇 개나 남겨 둘까요?",
        },
      },
      {
        keyword: "연결 풀",
        title: "동시 요청만큼 유휴 연결 남기기",
        scene: "pool",
        body: [
          "HTTP 클라이언트는 다 쓴 연결을 호스트별 **연결 풀**에 유휴 상태로 두었다가 다음 요청에 빌려줍니다. Go의 http.Transport는 호스트마다 유휴 연결을 MaxIdleConnsPerHost개까지 남기고, 이 값이 0이면 DefaultMaxIdleConnsPerHost인 2개를 남깁니다. 남길 자리가 없으면 돌아온 연결은 닫힙니다.",
          "고루틴 16개가 GET 25개씩, 모두 400개를 보냈습니다. 기본값에서는 백엔드가 연결 202개를 받았고, MaxIdleConnsPerHost를 16으로 두자 16개였습니다. 기본값 쪽 연결 수는 같은 조건으로 다시 돌릴 때마다 달랐습니다. 이 페이지의 Go 예제는 이 값을 동시 요청 수에 맞춥니다.",
        ],
        note: {
          kind: "limit",
          text: "클라이언트 쪽 연결은 재사용합니다. 그런데 앞에 프록시가 있으면 프록시와 백엔드 사이에 연결이 따로 있습니다. 그 구간은 어떻게 될까요?",
        },
      },
      {
        keyword: "업스트림 keepalive",
        title: "프록시와 백엔드 사이도 재사용하기",
        scene: "proxy",
        body: [
          "[리버스 프록시](reverse-proxy)는 클라이언트 연결과 따로 백엔드에 연결을 엽니다. nginx의 **업스트림 keepalive**는 워커마다 백엔드 유휴 연결을 정한 수만큼 캐시에 남기고, 전체 연결 수를 제한하지는 않습니다. nginx 1.29.7부터 keepalive 32 local이 기본값이고, 그 전에는 백엔드로 HTTP/1.0을 쓰는 것이 기본이라 keepalive와 HTTP/1.1을 직접 설정해야 했습니다.",
          "클라이언트와 nginx 1.30.8 사이는 재사용하고, nginx와 백엔드 사이만 바꿔 GET 20개를 보냈습니다. 1.29.7 이전 기본값처럼 keepalive 0에 HTTP/1.0을 쓰자 백엔드 연결이 20개, 지연 중앙값이 155ms였습니다. keepalive 16에 HTTP/1.1을 쓰자 백엔드 연결 1개, 중앙값 104ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "이제 두 구간 모두 유휴 연결을 오래 쥡니다. 그런데 연결을 언제 닫을지는 양 끝이 각자 정합니다. 서버가 먼저 닫으면 어떻게 될까요?",
        },
      },
      {
        keyword: "유휴 타임아웃",
        title: "서버가 닫는 순간 보낸 요청",
        scene: "race",
        body: [
          "서버는 보통 **유휴 타임아웃**이 지난 연결을 닫습니다. nginx keepalive_timeout의 기본값은 75s입니다. RFC 9112는 어느 쪽이든 연결을 언제든 닫을 수 있고, 서버가 유휴 연결을 닫기로 한 순간 클라이언트가 새 요청을 보내기 시작할 수 있다고 적습니다. 서버에게는 쉬던 연결을 닫은 것이고, 클라이언트에게는 진행 중인 요청이 끊긴 것입니다.",
          "nginx keepalive_timeout을 1s로 두고, IdleConnTimeout이 90s인 Go 클라이언트가 900ms부터 1100ms까지 5ms씩 늘려 쉰 뒤 요청을 하나씩 보냈습니다. POST 41개 중 6개가 EOF로 실패했고, 모두 유휴 950ms에서 1000ms 사이였습니다. 실패한 다음 요청은 새 연결을 열어 성공했습니다.",
          "GET은 같은 구간에서 10번 재사용한 연결이 끊겼지만, Go가 새 연결로 다시 보내 모두 성공했습니다. Go는 재사용한 연결의 네트워크 오류를 멱등 요청에만 다시 보냅니다. RFC 9110도 멱등이 아닌 요청을 클라이언트가 자동으로 [재시도](retry)하지 말라고(SHOULD NOT) 적습니다. POST라도 Idempotency-Key 헤더가 있으면 Go는 멱등 요청으로 봅니다([멱등 키](idempotency-key)).",
        ],
        note: {
          kind: "limit",
          text: "서버가 언제 닫을지 클라이언트는 미리 알 수 없습니다. 그렇다면 클라이언트가 늘 먼저 닫게 하면 어떨까요?",
        },
      },
      {
        keyword: "IdleConnTimeout",
        title: "클라이언트가 먼저 닫기",
        scene: "fix",
        body: [
          "클라이언트의 유휴 타임아웃을 서버보다 짧게 두면 서버가 닫기 전에 클라이언트가 연결을 버립니다. 같은 POST를 IdleConnTimeout 500ms로 보내자 실패는 0번이었습니다.",
          "AWS는 ALB 뒤 애플리케이션의 유휴 타임아웃을 로드 밸런서의 유휴 타임아웃(기본 60초)보다 길게 두라고 권합니다. 애플리케이션이 먼저 닫으면 ALB가 그 연결로 요청을 보내 502를 줄 수 있기 때문입니다. Node.js 서버는 ECONNRESET을 줄이려고 keepAliveTimeout(기본 5초)보다 1초 더 소켓을 열어 둡니다.",
        ],
        note: {
          kind: "cost",
          text: "유휴 타임아웃이 짧을수록 다시 쓸 연결도 줄어듭니다. 이 실행에서는 900ms 이상 쉰 연결이 이미 버려져 요청 42개가 모두 새 연결을 열었습니다. 반대로 연결 하나가 끝없이 오래 살면 문제는 없을까요?",
        },
      },
      {
        keyword: "keepalive_requests",
        title: "연결 하나의 요청 수 제한하기",
        scene: "cap",
        body: [
          "nginx는 연결 하나로 처리할 요청 수를 **keepalive_requests**로 제한하고, 다 차면 연결을 닫습니다. 기본값은 1000이고 1.19.10 전에는 100이었습니다. 문서는 연결별 메모리를 풀려면 연결을 주기적으로 닫아야 한다고 적습니다. keepalive_time(기본 1h)은 연결 하나로 요청을 처리할 수 있는 전체 시간을 제한합니다.",
          "keepalive_requests 50인 nginx에 GET 200개를 하나씩 보내자 클라이언트는 연결 4개를 썼습니다. 50번째 요청마다 연결이 닫혔고, 다음 요청이 새 연결을 열었습니다.",
          "Envoy에서는 max_requests_per_connection이 같은 상한이고, 지정하지 않으면 제한이 없습니다. 1로 두면 keep-alive를 끈 것과 같습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "persistent connection",
        gloss:
          "A connection that stays open after a response and carries the next requests and responses.",
      },
      {
        term: "connection pool",
        gloss:
          "Where a client keeps finished connections idle, per host, and lends them to the next request.",
        slug: "connection-pooling",
      },
      {
        term: "upstream keepalive",
        gloss:
          "A proxy setting that keeps idle connections to a backend in a cache and reuses them for later requests.",
      },
      {
        term: "idle timeout",
        gloss: "How long a connection may sit without a request before it is closed.",
      },
      {
        term: "keepalive_requests",
        gloss:
          "nginx's cap on the requests one connection may serve. When it is reached, the connection is closed.",
      },
    ],
    chapters: [
      {
        keyword: "handshake round trips",
        title: "A new connection for every request",
        scene: "new",
        body: [
          "A new connection per request means a [TCP handshake](tcp-handshake) round trip before the request goes out. With HTTPS, the [TLS handshake](tls-handshake) has to agree on keys before any HTTP message is sent.",
          "The scenes on this page are local runs recorded with Docker on one machine, not production traffic. netem adds 25 ms to every packet on the loopback, so a round trip is 50 ms. A Go client sent 20 GETs one after another to the page's Go backend.",
          "With a new connection for each request, the median latency was 102 ms over HTTP and 154 ms over HTTPS (TLS 1.3). The backend accepted 20 connections in each run.",
        ],
        note: {
          kind: "limit",
          text: "Each response costs two or three round trips. What if a connection stayed open after its response and carried the next request? That is a **persistent connection**.",
        },
      },
      {
        keyword: "persistent connection",
        title: "Keep the connection open after the response",
        scene: "reuse",
        body: [
          "In RFC 9112, HTTP/1.1 defaults to **persistent connections**. Unless either side sends close in the Connection header, the connection stays open after the response and the client sends its next request over it. HTTP/1.0 kept a connection only when both sides exchanged the keep-alive option.",
          "The same 20 GETs went over one connection. Only the first opened it and took 102 ms over HTTP and 157 ms over HTTPS; the median of the other 19 was 51 ms in both. The backend accepted one connection.",
          "A Go client reuses a connection once the response body is closed. The docs say a keep-alive connection may not be reused if the body is not read to completion and closed.",
        ],
        note: {
          kind: "limit",
          text: "One connection is enough for requests sent one after another. Many concurrent requests need several connections. Where do finished connections wait, and how many of them?",
        },
      },
      {
        keyword: "connection pool",
        title: "Keep as many idle connections as concurrent requests",
        scene: "pool",
        body: [
          "An HTTP client puts finished connections in a per-host **connection pool**, idle, and lends them to the next request. Go's http.Transport keeps up to MaxIdleConnsPerHost idle connections per host, and DefaultMaxIdleConnsPerHost (2) when the field is zero. A connection that comes back with no room left is closed.",
          "16 goroutines sent 25 GETs each, 400 in all. With the default, the backend accepted 202 connections; with MaxIdleConnsPerHost set to 16, it accepted 16. The count with the default changed from run to run under the same conditions. The Go example on this page sets the value to the expected concurrency.",
        ],
        note: {
          kind: "limit",
          text: "The client side now reuses connections. With a proxy in front, though, the proxy has its own connections to the backend. What happens on that hop?",
        },
      },
      {
        keyword: "upstream keepalive",
        title: "Reuse between the proxy and the backend too",
        scene: "proxy",
        body: [
          "A [reverse proxy](reverse-proxy) opens its own connections to the backend, apart from the client's. nginx **upstream keepalive** keeps up to the given number of idle backend connections in each worker's cache; it does not limit the total. Since nginx 1.29.7 the default is keepalive 32 local. Before that, HTTP/1.0 to the backend was the default, and keepalive and HTTP/1.1 had to be set by hand.",
          "Client to nginx 1.30.8 stayed reused, and only the nginx to backend hop changed for 20 GETs. With keepalive 0 and HTTP/1.0, as the defaults were before 1.29.7, the backend accepted 20 connections and the median latency was 155 ms. With keepalive 16 and HTTP/1.1 it accepted 1, with a median of 104 ms.",
        ],
        note: {
          kind: "limit",
          text: "Both hops now hold idle connections for a long time. Yet each end decides on its own when to close. What if the server closes first?",
        },
      },
      {
        keyword: "idle timeout",
        title: "A request sent as the server closes",
        scene: "race",
        body: [
          "Servers usually close a connection after an **idle timeout**; nginx keepalive_timeout defaults to 75s. RFC 9112 says a client, server or proxy may close the connection at any time, and a client might start a new request just as the server decides to close the idle connection. To the server it closed an idle connection; to the client a request was in progress.",
          "With nginx keepalive_timeout at 1s, a Go client with an IdleConnTimeout of 90s sent one request at a time after waiting idle for 900 ms up to 1100 ms in 5 ms steps. 6 of 41 POSTs failed with EOF, all between 950 ms and 1000 ms idle. The request after each failure opened a new connection and succeeded.",
          "In the same window, 10 GETs met a closed reused connection, and Go resent each on a new connection, so all succeeded. Go resends a request after a network error on a reused connection only when the request is idempotent. RFC 9110 also says a client SHOULD NOT automatically [retry](retry) a request with a non-idempotent method. A POST with an Idempotency-Key header counts as idempotent to Go ([idempotency key](idempotency-key)).",
        ],
        note: {
          kind: "limit",
          text: "The client cannot know when the server will close. What if the client always closed first?",
        },
      },
      {
        keyword: "IdleConnTimeout",
        title: "Let the client close first",
        scene: "fix",
        body: [
          "With a client idle timeout shorter than the server's, the client drops a connection before the server closes it. The same POSTs with IdleConnTimeout at 500 ms failed 0 times.",
          "AWS recommends an idle timeout for applications behind an ALB that is longer than the load balancer's (60 seconds by default). If the application closes first, the ALB may send a request on that connection and return 502. A Node.js server keeps the socket open 1 second past keepAliveTimeout (5 seconds by default) to reduce ECONNRESET errors.",
        ],
        note: {
          kind: "cost",
          text: "The shorter the idle timeout, the fewer connections are left to reuse. In this run every connection idle for 900 ms or more had already been dropped, so all 42 requests opened a new one. And can a connection that lives forever cause trouble too?",
        },
      },
      {
        keyword: "keepalive_requests",
        title: "Cap the requests one connection serves",
        scene: "cap",
        body: [
          "nginx caps the requests one connection may serve with **keepalive_requests** and closes the connection when the cap is reached. The default is 1000; before 1.19.10 it was 100. The docs say closing connections periodically is necessary to free per-connection memory allocations. keepalive_time (default 1h) limits the total time one connection may serve requests.",
          "200 GETs one after another to nginx with keepalive_requests 50 used 4 client connections. The connection closed after every 50th request, and the next request opened a new one.",
          "In Envoy, max_requests_per_connection is the same cap, with no limit unless set. Setting it to 1 effectively disables keep-alive.",
        ],
      },
    ],
  },
};
