import {
  BASE_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/l4-l7-load-balancer/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/l4-l7-load-balancer.tsv
// 기록한 실행: research/verify/l4-l7-load-balancer/run.sh (results.tsv, recordedRuns.ts)

/** One fixed run of the L4/L7 model. */
export interface FlowScene {
  readonly params: SimulationParams;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** A model run, or "address" for the recorded client address runs. */
  readonly scene: FlowScene | "address";
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  short: { params: { ...BASE_PARAMS, keepAlive: false } },
  keepL4: { params: BASE_PARAMS },
  keepL7: { params: { ...BASE_PARAMS, mode: "l7" } },
  retry: { params: { ...BASE_PARAMS, mode: "l7", failing: "c", numRetries: 2 } },
} as const satisfies Record<string, FlowScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "L4 로드 밸런서",
        gloss:
          "TCP 연결 단위로 대상을 고르고, 연결 안의 바이트를 해석하지 않고 그대로 옮기는 로드 밸런서입니다.",
      },
      {
        term: "연결 단위 분산",
        gloss:
          "연결이 열릴 때 대상을 한 번 정하고, 그 연결로 오는 요청을 모두 같은 대상에 보내는 분산입니다.",
      },
      {
        term: "L7 로드 밸런서",
        gloss: "HTTP 같은 애플리케이션 프로토콜을 해석해 요청마다 대상을 고르는 로드 밸런서입니다.",
      },
      {
        term: "경로 기반 라우팅",
        gloss:
          "요청 경로나 헤더를 규칙과 맞춰 보내는 곳과 정책(재시도, timeout)을 고르는 일입니다.",
      },
      {
        term: "PROXY 프로토콜",
        gloss:
          "프록시가 백엔드로 여는 연결 맨 앞에 원래 클라이언트의 주소와 포트를 적어 보내는 헤더 형식입니다.",
      },
    ],
    chapters: [
      {
        keyword: "L4 로드 밸런서",
        title: "연결이 열릴 때 백엔드 고르기",
        scene: SCENES.short,
        body: [
          "**L4 로드 밸런서**는 TCP 연결 단위로 대상을 고릅니다. AWS Network Load Balancer는 프로토콜, 출발지와 목적지의 IP와 포트, TCP 시퀀스 번호로 흐름 해시를 만들어 대상을 고르고, TCP 연결 하나를 그 연결이 끝날 때까지 한 대상에 보냅니다. Envoy의 tcp_proxy 필터는 클라이언트와 업스트림 클러스터 사이에서 연결을 1:1로 프록시합니다. 연결 안의 HTTP 요청은 해석하지 않습니다.",
          "이 페이지의 기록은 운영 트래픽이 아니라 한 머신의 Docker에서 돌린 로컬 실행입니다. Envoy 1.36.4의 tcp_proxy 뒤에 Go 백엔드 a, b, c를 두고, 클라이언트 4개가 요청 200개씩을 하나씩 보냈습니다. 요청마다 새 연결을 열자 백엔드는 연결과 요청을 267, 266, 267개씩 받았습니다.",
          "이 장면도 연결이 열릴 때마다 [라운드 로빈](lb-algorithms)으로 백엔드를 고릅니다. 이 시뮬레이션에서 요청 48건이 16건씩 나뉩니다.",
        ],
        note: {
          kind: "limit",
          text: "연결이 짧으면 연결을 나누는 일이 곧 요청을 나누는 일입니다. 그렇다면 클라이언트가 연결을 열어 두고 계속 쓰면 어떻게 될까요?",
        },
      },
      {
        keyword: "연결 단위 분산",
        title: "오래 사는 연결에 묶인 요청",
        scene: SCENES.keepL4,
        body: [
          "같은 클라이언트 4개가 연결을 하나씩 열어 두고 요청 200개를 그 연결로 보냈습니다([HTTP 연결 재사용](http-keep-alive)). 연결 4개가 백엔드 3개에 라운드 로빈으로 나뉘어 b가 연결 2개를 받았고, 요청 800개 중 400개가 b로 갔습니다. 이 시뮬레이션에서도 a가 연결 2개와 요청 48건 중 24건을 받습니다. L4는 연결이 열릴 때 한 번만 고르므로 이것이 **연결 단위 분산**입니다.",
          "gRPC에서 이 문제가 커집니다. Kubernetes 블로그는 gRPC가 HTTP/2 위에서 동작하고, HTTP/2는 오래 사는 TCP 연결 하나에 모든 요청을 다중화하므로 연결 단위 분산이 쓸모가 거의 없다고 설명합니다. 연결이 맺어진 뒤로는 모든 요청이 한 파드에 고정됩니다. HTTP/1.1은 동시 요청마다 연결을 따로 열고 연결이 일정 시간 뒤 닫혀서, 요청이 여러 연결에 돌아가며 퍼집니다.",
        ],
        note: {
          kind: "limit",
          text: "부하는 요청에서 오는데 L4는 요청을 보지 못합니다. 그렇다면 요청을 하나씩 해석해서 그때마다 백엔드를 고르면 어떨까요?",
        },
      },
      {
        keyword: "L7 로드 밸런서",
        title: "요청마다 백엔드 고르기",
        scene: SCENES.keepL7,
        body: [
          "**L7 로드 밸런서**는 HTTP를 해석해 요청마다 대상을 고릅니다. AWS Application Load Balancer는 요청을 받으면 리스너 규칙을 우선순위대로 평가하고, 기본 라우팅 알고리즘은 라운드 로빈입니다. gRPC 블로그는 L7 로드 밸런서가 HTTP/2를 종료하고 해석하므로 클라이언트 하나의 스트림을 여러 백엔드에 나눌 수 있다고 설명합니다. 여러 대상에 나눠 주는 [리버스 프록시](reverse-proxy)라고 볼 수 있습니다.",
          "같은 연결 4개를 Envoy의 HTTP 연결 관리자로 받자 요청 800개가 267, 266, 267개로 나뉘었습니다. 클라이언트 연결과 백엔드 연결은 따로입니다. Envoy는 백엔드마다 연결 2개를 열었고, ALB도 여러 클라이언트의 요청을 백엔드 연결 하나로 보낼 수 있습니다.",
        ],
        note: {
          kind: "cost",
          text: "요청을 해석하는 만큼 일이 늘어납니다. 클라이언트 하나가 연결 하나로 요청 2,000개를 보낸 기록에서 지연 중앙값은 직접 연결 0.11ms, L4 0.26ms, L7 0.39ms였습니다. gRPC 블로그도 L3/L4가 처리를 아주 적게 해서 L7보다 지연을 덜 더한다고 설명합니다. 대신 요청을 해석하는 L7은 응답의 상태 코드도 봅니다. 백엔드 하나가 503만 돌려주면 어떻게 될까요?",
        },
      },
      {
        keyword: "경로 기반 라우팅",
        title: "상태 코드를 보고 다른 백엔드로 다시 보내기",
        scene: SCENES.retry,
        body: [
          "이 실행에서 c는 모든 요청에 503을 돌려줍니다. L4에서는 c에 붙은 연결의 요청 200개가 모두 실패했습니다. L4는 응답도 바이트로 옮길 뿐이라 상태 코드를 보고 대응하지 못합니다. 재시도가 없는 L7 경로에서도 c로 간 267개가 실패했습니다.",
          "L7은 요청 경로로 규칙을 고릅니다(**경로 기반 라우팅**). 이 페이지의 Envoy 설정은 /api/에만 retry_on 5xx와 num_retries 2를 둡니다. Envoy는 5xx 응답이나 응답이 없을 때 [재시도](retry)하고, previous_hosts 조건은 이미 시도한 호스트를 다시 고르지 않게 합니다. 클라이언트 하나가 /api/에 요청을 하나씩 보내자 200개가 모두 성공했습니다. 이 장면의 시뮬레이션도 c로 간 요청을 다른 백엔드에서 받아 실패가 0건입니다.",
        ],
        note: {
          kind: "cost",
          text: "클라이언트 4개가 동시에 /api/로 보내자 800개 중 130개가 실패했습니다. Envoy는 클러스터에서 동시에 진행하는 재시도를 max_retries(기본 3개)로 제한하고, 넘친 130번을 upstream_rq_retry_overflow로 셌습니다. 재시도에는 기준 25ms의 [지수 백오프](exponential-backoff)도 붙습니다. 이제 백엔드가 받는 연결의 상대는 클라이언트가 아니라 로드 밸런서입니다. 백엔드는 클라이언트 주소를 어떻게 알 수 있을까요?",
        },
      },
      {
        keyword: "PROXY 프로토콜",
        title: "백엔드에 클라이언트 주소 넘기기",
        scene: "address",
        body: [
          "프록시를 거치면 백엔드가 받는 TCP 연결의 상대는 로드 밸런서입니다. 기록에서 tcp_proxy 뒤의 백엔드는 Envoy의 주소만 보았습니다. AWS의 ALB 문서도 로드 밸런서가 트래픽을 가로채므로 서버 접근 로그에는 로드 밸런서의 IP만 남는다고 적습니다.",
          "L4는 연결 맨 앞에 **PROXY 프로토콜** 헤더를 붙여 주소를 넘깁니다. v1은 PROXY TCP4 192.168.0.1 192.168.0.11 56324 443처럼 사람이 읽는 한 줄이고 CRLF로 끝납니다. Envoy는 upstream_proxy_protocol로, nginx stream은 proxy_protocol on으로 이 헤더를 보냅니다. 같은 실행에서 헤더를 읽는 포트로 보내자 백엔드가 클라이언트 주소를 보았습니다. AWS Network Load Balancer는 v2 헤더를 보내고, IP 대상 그룹의 TCP와 TLS에서는 클라이언트 IP 보존이 기본으로 꺼져 있습니다.",
          "L7은 요청 헤더에 주소를 적습니다. use_remote_address가 true인 Envoy는 클라이언트 주소를 X-Forwarded-For에 덧붙였고, ALB도 기본으로 덧붙입니다.",
        ],
        note: {
          kind: "cost",
          text: "PROXY 프로토콜을 받는 쪽은 그 헤더를 기대하도록 설정해야 하고, 헤더가 있는지 추측하면 안 됩니다. 아무나 헤더를 보낼 수 있으면 주소를 속일 수 있기 때문입니다. AWS도 헤더를 해석하지 못하는 대상은 실패하고 헬스 체크에서도 떨어질 수 있다고 경고합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "L4 load balancer",
        gloss:
          "A load balancer that picks a target per TCP connection and copies the bytes inside without parsing them.",
      },
      {
        term: "Connection-level balancing",
        gloss:
          "Choosing a target once when a connection opens and sending every request on that connection to it.",
      },
      {
        term: "L7 load balancer",
        gloss:
          "A load balancer that parses an application protocol such as HTTP and picks a target per request.",
      },
      {
        term: "Path-based routing",
        gloss:
          "Matching a request's path or headers against rules to choose where it goes and which policy (retries, timeouts) applies.",
      },
      {
        term: "PROXY protocol",
        gloss:
          "A header a proxy writes at the start of its connection to the backend, carrying the original client's address and port.",
      },
    ],
    chapters: [
      {
        keyword: "L4 load balancer",
        title: "Pick a backend when a connection opens",
        scene: SCENES.short,
        body: [
          "An **L4 load balancer** picks a target per TCP connection. The AWS Network Load Balancer selects a target with a flow hash of the protocol, the source and destination IP addresses and ports, and the TCP sequence number, and routes each TCP connection to a single target for the life of the connection. Envoy's tcp_proxy filter performs a 1:1 connection proxy between clients and an upstream cluster. It does not parse the HTTP requests inside.",
          "The runs on this page are local runs in Docker on one machine, not production traffic. Go backends a, b and c sit behind Envoy 1.36.4's tcp_proxy, and four clients send 200 requests each, one after another. With a new connection per request, the backends took 267, 266 and 267 connections and requests.",
          "This scene also picks a backend by [round robin](lb-algorithms) whenever a connection opens. In this simulation 48 requests split 16 each.",
        ],
        note: {
          kind: "limit",
          text: "With short connections, splitting connections is splitting requests. So what happens when clients keep their connections open and reuse them?",
        },
      },
      {
        keyword: "Connection-level balancing",
        title: "Requests tied to a long-lived connection",
        scene: SCENES.keepL4,
        body: [
          "The same four clients each kept one connection open and sent their 200 requests over it ([HTTP keep-alive](http-keep-alive)). Round robin spread four connections over three backends, so b took two connections and 400 of the 800 requests. In this simulation too, a takes two connections and 24 of 48 requests. L4 chooses only once, when a connection opens: this is **connection-level balancing**.",
          "gRPC makes it worse. The Kubernetes blog explains that gRPC is built on HTTP/2, which is designed to have a single long-lived TCP connection across which all requests are multiplexed, so connection-level balancing isn't very useful. Once the connection is established, all requests get pinned to a single destination pod. HTTP/1.1 opens a connection per concurrent request and its connections expire after some time, so requests cycle across many connections.",
        ],
        note: {
          kind: "limit",
          text: "Load comes from requests, and L4 cannot see them. So what if the balancer parsed each request and picked a backend every time?",
        },
      },
      {
        keyword: "L7 load balancer",
        title: "Pick a backend per request",
        scene: SCENES.keepL7,
        body: [
          "An **L7 load balancer** parses HTTP and picks a target per request. The AWS Application Load Balancer evaluates the listener rules in priority order when it receives a request, and its default routing algorithm is round robin. The gRPC blog explains that an L7 load balancer terminates and parses HTTP/2, so it can distribute the streams from one client among multiple backends. It is a [reverse proxy](reverse-proxy) that spreads requests over several targets.",
          "Taking the same four connections into Envoy's HTTP connection manager split the 800 requests 267, 266 and 267. Client connections and backend connections are separate: Envoy opened two connections to each backend, and ALB can route requests from many clients to a target through a single backend connection.",
        ],
        note: {
          kind: "cost",
          text: "Parsing every request is more work. With one client sending 2,000 requests over one connection, the median latency was 0.11 ms direct, 0.26 ms through L4 and 0.39 ms through L7. The gRPC blog also says L3/L4 does very little processing and adds less latency than L7. In return, an L7 balancer sees each response's status code. What happens when one backend answers only 503?",
        },
      },
      {
        keyword: "Path-based routing",
        title: "Retry on another backend by status code",
        scene: SCENES.retry,
        body: [
          "In this run c answers every request with 503. Through L4, all 200 requests on the connection pinned to c failed. L4 only copies the response bytes, so it cannot act on the status code. On an L7 route with no retries, the 267 requests sent to c failed as well.",
          "L7 picks rules by request path (**path-based routing**). This page's Envoy config sets retry_on 5xx and num_retries 2 on /api/ only. Envoy [retries](retry) when the upstream answers 5xx or does not answer, and the previous_hosts predicate rejects hosts the request already tried. With one client sending requests to /api/ one at a time, all 200 succeeded. In this scene's simulation, too, requests sent to c are answered by another backend, with 0 failures.",
        ],
        note: {
          kind: "cost",
          text: "With four clients sending to /api/ at once, 130 of 800 failed. Envoy limits the retries in flight to a cluster with max_retries (3 by default) and counted the 130 overflows in upstream_rq_retry_overflow. Retries also wait for an exponential back-off with a 25 ms base. And the backend's TCP peer is now the load balancer, not the client. How does the backend learn the client's address?",
        },
      },
      {
        keyword: "PROXY protocol",
        title: "Pass the client address to the backend",
        scene: "address",
        body: [
          "Behind a proxy, the peer of the backend's TCP connection is the load balancer. In the runs, the backend behind tcp_proxy saw only Envoy's address. The AWS docs for ALB also note that because load balancers intercept traffic between clients and servers, server access logs contain only the load balancer's IP address.",
          "L4 passes the address in a **PROXY protocol** header at the start of the connection. Version 1 is one human-readable line such as PROXY TCP4 192.168.0.1 192.168.0.11 56324 443, ending in CRLF. Envoy sends it with upstream_proxy_protocol and nginx stream with proxy_protocol on. In the same runs, sending to a port that reads the header let the backend see the client's address. The AWS Network Load Balancer sends version 2, and for TCP and TLS on IP target groups client IP preservation is off by default.",
          "L7 writes the address into a request header. Envoy with use_remote_address set to true appended the client's address to X-Forwarded-For, and ALB appends it by default.",
        ],
        note: {
          kind: "cost",
          text: "The receiver of the PROXY protocol must be configured to expect the header and must not guess whether it is present, because anyone who can send it could spoof their address. AWS also warns that targets that cannot parse the header may fail, including their health checks.",
        },
      },
    ],
  },
};
