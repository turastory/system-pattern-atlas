import type { SceneId } from "@/entities/pattern/catalog/api-gateway/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/api-gateway.tsv
// 기록한 실행: research/verify/api-gateway/run.sh (results.tsv, recordedRuns.ts)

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
        term: "게이트웨이 라우팅",
        gloss:
          "여러 서비스 앞에 입구 하나를 두고, 요청의 경로나 헤더를 보고 맞는 서비스로 보내는 방식입니다.",
      },
      {
        term: "게이트웨이 오프로딩",
        gloss:
          "인증, TLS 종료, 요청 한도처럼 여러 서비스에 공통인 일을 서비스 대신 게이트웨이가 맡는 방식입니다.",
      },
      {
        term: "사용자별 요청 한도",
        gloss:
          "검증한 사용자마다 토큰 버킷을 따로 두고, 버킷이 비면 그 사용자의 요청만 429로 거절하는 설정입니다.",
        slug: "rate-limiting",
      },
      {
        term: "게이트웨이 집계",
        gloss:
          "클라이언트의 요청 하나를 받아 여러 서비스에 보내고, 답을 모아 응답 하나로 돌려주는 방식입니다.",
      },
      {
        term: "BFF",
        gloss:
          "Backends for Frontends. 모바일 앱, 웹처럼 클라이언트 종류마다 게이트웨이를 따로 두는 변형입니다.",
      },
      {
        term: "단일 장애점",
        gloss: "그 하나가 멈추면 시스템 전체가 함께 멈추는 구성 요소입니다.",
      },
    ],
    chapters: [
      {
        keyword: "직접 호출",
        title: "클라이언트가 서비스마다 직접 부르기",
        scene: "direct",
        body: [
          "서비스가 여럿이면 처음에는 클라이언트가 서비스마다 주소를 알고 직접 부릅니다. Microsoft는 이 구성에서 클라이언트가 엔드포인트를 모두 알아야 하고, API가 바뀌거나 서비스를 둘로 나누면 서비스와 클라이언트 코드를 함께 고쳐야 한다고 설명합니다.",
          "토큰 검사도 서비스마다 따로 합니다. 이 시뮬레이션에서 요청 6건 중 토큰이 없거나 틀린 2건은 orders가 받아서 직접 거절했습니다.",
        ],
        note: {
          kind: "limit",
          text: "서비스가 늘거나 나뉠 때마다 클라이언트를 고쳐 다시 배포해야 합니다. 그렇다면 서비스들 앞에 입구를 하나만 두면 어떨까요? 이것이 **게이트웨이 라우팅**입니다.",
        },
      },
      {
        keyword: "게이트웨이 라우팅",
        title: "경로를 보고 서비스 고르기",
        scene: "routing",
        body: [
          "게이트웨이는 요청을 받아 경로, 헤더, IP, 포트를 보고 맞는 서비스로 보냅니다. [L4와 L7 로드 밸런서](l4-l7-load-balancer)의 L7 라우팅과 같은 일이고, 하는 일만 보면 [리버스 프록시](reverse-proxy)입니다. 클라이언트는 게이트웨이 주소 하나만 알면 되고, 뒤에서 서비스를 합치거나 나눠도 라우팅만 바뀝니다.",
          "기록한 로컬 실행에서 Envoy 1.36.4 게이트웨이 하나의 주소로 /orders/, /users/, /home/이 각 서비스에 닿았고, 경로가 없는 /payments/1은 게이트웨이가 404로 답했습니다.",
        ],
        note: {
          kind: "limit",
          text: "입구는 하나가 되었지만 토큰 검사는 여전히 서비스마다 있고, 틀린 요청도 서비스까지 갑니다. 그렇다면 검사를 입구에서 한 번만 하면 어떨까요?",
        },
      },
      {
        keyword: "게이트웨이 오프로딩",
        title: "토큰 검사를 게이트웨이로 옮기기",
        scene: "offload",
        body: [
          "Microsoft의 **게이트웨이 오프로딩** 패턴은 인증, TLS 종료, 모니터링, 스로틀링 같은 공통 관심사를 게이트웨이가 맡게 합니다. Envoy의 __jwt_authn__ 필터는 JWT의 서명, audience, issuer, 만료 시각을 검사하고 실패한 요청을 거절합니다. 이 시뮬레이션에서 틀린 요청 2건은 게이트웨이에서 멈췄고 서비스는 한 건도 거절할 필요가 없었습니다.",
          "기록한 로컬 실행에서 토큰 없는 호출 50건과 다른 키로 서명한 호출 50건이 모두 401이었고 orders는 0건을 받았습니다. 게이트웨이는 검증한 sub 클레임을 x-user-id로 넘겨, 클라이언트가 x-user-id: admin을 보내도 orders는 user-42를 받았습니다. 같은 헤더를 orders:8080에 직접 보내자 orders는 admin을 믿었습니다. Microsoft는 백엔드가 게이트웨이를 거친 요청만 받게 하고, 검증하지 않은 전달 헤더를 신원의 증거로 쓰지 말라고 합니다.",
        ],
        note: {
          kind: "limit",
          text: "검증된 사용자라도 한 명이 요청을 쏟아내면 그 요청이 모든 서비스로 흘러갑니다. 그렇다면 같은 입구에서 사용자마다 한도를 걸면 어떨까요?",
        },
      },
      {
        keyword: "사용자별 요청 한도",
        title: "검증한 사용자마다 요청 한도 걸기",
        scene: "limit",
        body: [
          "Envoy의 __local_ratelimit__ 필터는 [토큰 버킷](token-bucket)으로 요청을 세고, 토큰이 없으면 429로 답합니다. 페이지의 설정은 JWT 검사 뒤에 이 필터를 두고 x-user-id마다 버킷을 따로 둡니다. 이 시뮬레이션은 max_tokens를 4로 줄였고, user-42가 한꺼번에 보낸 8건 중 4건이 429였으며 user-7의 2건은 모두 통과했습니다.",
          "기록한 로컬 실행(max_tokens 20, tokens_per_fill 10, fill_interval 1s)에서 user-42의 연속 호출 100건 중 20건이 200, 80건이 429였고 orders는 20건만 받았습니다. 바로 뒤 user-7의 10건은 모두 200이었습니다. 이 버킷은 Envoy 프로세스마다 따로 셉니다.",
        ],
        note: {
          kind: "limit",
          text: "주문과 프로필을 함께 보여 주는 화면은 여전히 클라이언트가 두 번 왕복해야 합니다. 그렇다면 게이트웨이가 대신 두 서비스를 부르고 답을 모아 주면 어떨까요?",
        },
      },
      {
        keyword: "게이트웨이 집계",
        title: "한 번의 호출로 두 서비스의 답 모으기",
        scene: "aggregate",
        body: [
          "**게이트웨이 집계**는 요청 하나를 받아 여러 서비스에 보내고 답을 모아 돌려줍니다. Microsoft는 셀룰러처럼 지연이 큰 네트워크에서 효과가 크다고 하고, 집계는 자원 요구가 달라 게이트웨이 안보다 뒤의 집계 서비스로 두라고 권합니다. Sam Newman이 설명한 **BFF(Backends for Frontends)**에서도 BFF로 들어온 호출 하나가 여러 서비스 호출로 이어지는 일이 흔합니다.",
          "이 시뮬레이션에서 왕복이 50ms일 때 두 번 차례로 부른 화면은 104ms, /home 한 번은 54ms였습니다. 기록한 로컬 실행에서 클라이언트의 패킷마다 25ms를 더하자 p50이 차례로 두 번 54.533ms, /home 한 번 27.645ms였습니다. 두 번을 동시에 보내도 27.348ms였지만, 클라이언트가 보낸 요청은 두 건이었습니다.",
        ],
        note: {
          kind: "cost",
          text: "집계 서비스는 한쪽이 느리거나 실패할 때 일부만 돌려줄지 전부 실패시킬지 정해야 합니다. 그리고 이제 모든 요청이 게이트웨이를 지납니다. 그렇다면 게이트웨이가 멈추면 어떻게 될까요?",
        },
      },
      {
        keyword: "단일 장애점",
        title: "게이트웨이 하나가 모든 경로를 멈추는 문제",
        scene: "down",
        body: [
          "모든 요청이 지나는 게이트웨이는 **단일 장애점**과 병목이 될 수 있습니다. Microsoft는 게이트웨이 인스턴스를 여러 대 두라고 권합니다. 기록한 로컬 실행에서 게이트웨이를 멈추자 /orders/와 /users/로 보낸 호출 20건씩이 모두 연결에 실패했고, orders:8080에 직접 보낸 20건은 모두 200이었습니다.",
          "게이트웨이는 모든 요청에 홉을 하나 더합니다. 기록한 로컬 실행에서 GET의 p50이 직접 0.078ms, 게이트웨이를 거치면 0.249ms였고, 다시 재도 0.083ms와 0.256ms였습니다. 게이트웨이 하나가 15.48MiB를 썼습니다. 한 머신에서 잰 값이라 절대값보다 차이를 보는 것이 맞습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Gateway routing",
        gloss:
          "One entry in front of several services that sends each request to the right one by its path or headers.",
      },
      {
        term: "Gateway offloading",
        gloss:
          "The gateway takes on work shared by several services, such as authentication, TLS termination and request limits.",
      },
      {
        term: "Per-user rate limit",
        gloss:
          "A token bucket for every verified user; when a bucket is empty, only that user's requests get 429.",
        slug: "rate-limiting",
      },
      {
        term: "Gateway aggregation",
        gloss:
          "The gateway takes one client request, sends requests to several services and returns their answers as one response.",
      },
      {
        term: "BFF",
        gloss:
          "Backends for Frontends: a variation with a separate gateway for each kind of client, such as the mobile app and the web.",
      },
      {
        term: "Single point of failure",
        gloss: "A component whose failure stops the whole system with it.",
      },
    ],
    chapters: [
      {
        keyword: "Direct calls",
        title: "The client calls every service itself",
        scene: "direct",
        body: [
          "With several services, the client first knows each one's address and calls it directly. Microsoft notes that the client must then know every endpoint, and that when an API changes or a service is split in two, both the service and the client code change.",
          "Every service also checks tokens on its own. In this simulation, of 6 requests the 2 without a valid token reached orders, which refused them itself.",
        ],
        note: {
          kind: "limit",
          text: "Each time a service is added or split, the client has to change and ship again. What if the services had a single entry in front of them? That is **gateway routing**.",
        },
      },
      {
        keyword: "Gateway routing",
        title: "Pick the service by path",
        scene: "routing",
        body: [
          "The gateway takes each request and sends it to the right service by path, header, IP or port. It is the L7 routing of an [L4 vs L7 load balancer](l4-l7-load-balancer), and by what it does a [reverse proxy](reverse-proxy). The client knows one address, and when services behind it are merged or split, only the routing changes.",
          "In the recorded local run, one Envoy 1.36.4 gateway address reached orders, users and home for /orders/, /users/ and /home/, and the gateway answered /payments/1, which has no route, with 404.",
        ],
        note: {
          kind: "limit",
          text: "There is one entry now, but every service still checks tokens, and bad requests still travel all the way to them. What if the entry checked once instead?",
        },
      },
      {
        keyword: "Gateway offloading",
        title: "Move the token check to the gateway",
        scene: "offload",
        body: [
          "Microsoft's **gateway offloading** pattern has the gateway handle cross-cutting concerns such as authentication, TLS termination, monitoring and throttling. Envoy's __jwt_authn__ filter verifies a JWT's signature, audiences, issuer and expiry and rejects the request when that fails. In this simulation the 2 bad requests stopped at the gateway, and no service had to refuse anything.",
          "In the recorded local run, 50 calls without a token and 50 signed with another key all got 401, and orders received none of them. The gateway passes the verified sub claim as x-user-id, so a client sending x-user-id: admin still reached orders as user-42. Sent straight to orders:8080, the same header made orders believe admin. Microsoft says to have backends accept requests only through the gateway and not to treat unverified forwarded headers as proof of identity.",
        ],
        note: {
          kind: "limit",
          text: "A verified user can still pour requests in, and they flow on to every service. What if the same entry gave each user a limit?",
        },
      },
      {
        keyword: "Per-user rate limit",
        title: "Limit every verified user",
        scene: "limit",
        body: [
          "Envoy's __local_ratelimit__ filter counts requests with a [token bucket](token-bucket) and answers 429 when no token is left. The page's config runs it after the JWT check, with a bucket for every x-user-id. This simulation lowers max_tokens to 4: of the 8 requests user-42 sent at once, 4 got 429, and both of user-7's passed.",
          "In the recorded local run (max_tokens 20, tokens_per_fill 10, fill_interval 1s), 100 back-to-back calls from user-42 got 20 200s and 80 429s, and orders received only 20. user-7's 10 calls right after all got 200. The buckets are counted per Envoy process.",
        ],
        note: {
          kind: "limit",
          text: "A screen that shows orders and a profile together still costs the client two round trips. What if the gateway called both services and put the answers together?",
        },
      },
      {
        keyword: "Gateway aggregation",
        title: "Collect two services' answers in one call",
        scene: "aggregate",
        body: [
          "**Gateway aggregation** takes one request, sends requests to several services and returns their answers together. Microsoft says it helps most over high-latency networks such as cellular, and suggests an aggregation service behind the gateway rather than inside it, since aggregation has different resource needs. In the **BFF (Backends for Frontends)** Sam Newman describes, a single call into the BFF commonly turns into several downstream calls too.",
          "In this simulation, with a 50 ms round trip, a screen with two calls in a row took 104 ms and one /home call 54 ms. In the recorded local run, with 25 ms added to every packet the client sends, the p50 was 54.533 ms for two calls in a row and 27.645 ms for one /home call. Two calls sent at once took 27.348 ms, but the client sent two requests.",
        ],
        note: {
          kind: "cost",
          text: "The aggregation service has to decide whether to return part of the answer or fail the whole call when one side is slow or down. And now every request passes the gateway. What happens when the gateway stops?",
        },
      },
      {
        keyword: "Single point of failure",
        title: "One gateway stops every route",
        scene: "down",
        body: [
          "A gateway that every request passes can become a **single point of failure** and a bottleneck. Microsoft recommends running several gateway instances. In the recorded local run, with the gateway stopped, 20 calls each to /orders/ and /users/ all failed to connect, while 20 calls straight to orders:8080 all got 200.",
          "The gateway also adds a hop to every request. In the recorded local run, GET had a p50 of 0.078 ms direct and 0.249 ms through the gateway, and 0.083 ms and 0.256 ms when measured again. One gateway used 15.48 MiB. These are values from one machine, so the difference matters more than the absolute numbers.",
        ],
      },
    ],
  },
};
