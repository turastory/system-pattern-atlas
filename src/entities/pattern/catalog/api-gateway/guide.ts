import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/api-gateway.tsv
// 실행 기록: research/verify/api-gateway (Envoy 1.36.4 게이트웨이와 Go 서비스, 한 머신의 Docker;
// evidence/verify/api-gateway)
export const guide: PatternGuide = {
  whenToUse: [
    "클라이언트가 여러 서비스를 함께 써야 할 때. 게이트웨이가 없으면 클라이언트는 서비스마다 엔드포인트를 알아야 하고, 서비스가 바뀔 때마다 함께 고쳐야 합니다. Microsoft는 게이트웨이를 두면 클라이언트는 엔드포인트 하나만 알고, 서비스를 합치거나 나누거나 바꿔도 라우팅만 바뀐다고 설명합니다. 이 항목의 기록에서 클라이언트는 gateway:8000 하나로 orders, users, /home에 닿았습니다.",
    "인증과 요청 한도를 서비스마다 따로 구현하지 않으려 할 때. Microsoft의 게이트웨이 오프로딩 패턴은 인증, TLS 종료, 모니터링, 스로틀링 같은 공통 관심사를 게이트웨이가 맡게 합니다. 이 항목의 기록에서 토큰이 없거나 다른 키로 서명된 호출 100건은 모두 401이었고 orders에는 한 건도 닿지 않았습니다. 사용자별 버킷은 user-42의 호출 100건 중 20건만 통과시키고 user-7의 10건은 모두 통과시켰습니다.",
    "지연이 큰 네트워크의 클라이언트가 화면 하나에 여러 서비스를 부를 때. Microsoft는 게이트웨이가 요청 하나를 받아 여러 백엔드에 보내고 결과를 모아 돌려주면, 셀룰러처럼 지연이 큰 네트워크에서 성능이 좋아진다고 설명합니다. 이 항목의 기록에서 패킷마다 25ms를 더하자 화면 하나의 p50이 차례로 두 번 부르면 54.533ms, /home 한 번이면 27.645ms였습니다.",
  ],
  whenNotToUse: [
    "서비스가 한두 개뿐인 단순한 애플리케이션일 때. Microsoft는 이런 경우 게이트웨이 라우팅이 맞지 않을 수 있다고 적습니다. microservices.io는 게이트웨이가 개발, 배포, 관리해야 할 부분이 하나 더 늘어나는 것을 단점으로 꼽습니다.",
    "지연에 민감하고 게이트웨이로 넘길 기능이 가벼울 때. 게이트웨이는 모든 요청에 네트워크 홉을 하나 더합니다. 이 항목의 기록에서 GET의 p50이 직접 0.078ms, 게이트웨이를 거치면 0.249ms였습니다. 한 머신에서 잰 값입니다.",
    "게이트웨이에 서비스별 로직을 넣어야 할 때. Microsoft는 비즈니스 로직을 게이트웨이로 옮기지 말라고 하고, 백엔드를 바꿀 때마다 게이트웨이 설정도 바꿔야 하면 오프로딩이 맞지 않을 수 있다고 설명합니다. 응답을 모으는 일도 게이트웨이 뒤의 집계 서비스로 두라고 권합니다.",
    "게이트웨이를 여러 대로 운영할 수 없을 때. 모든 요청이 지나는 게이트웨이는 단일 장애점과 병목이 될 수 있고, Microsoft는 인스턴스를 여러 대 두라고 권합니다. 이 항목의 기록에서 게이트웨이를 멈추자 /orders/와 /users/로 보낸 호출이 모두 실패했고, orders는 직접 부르면 그대로 답했습니다.",
  ],
  cases: [
    {
      title: "Netflix Zuul",
      scenario:
        "Zuul은 동적 라우팅, 모니터링, 복원력, 보안을 맡는 L7 애플리케이션 게이트웨이입니다. Netflix의 위키는 Zuul 필터로 특정 고객이나 기기의 요청을 디버깅용 API 클러스터로 보낼 수 있고, 서부 리전의 요청을 동부로 보내는 데 Zuul을 쓴다고 적습니다. 오리진 호출은 Hystrix로 감싸 문제가 생기면 트래픽을 덜어 내고 우선순위를 정합니다.",
      sourceLabel: "Netflix/zuul wiki: How We Use Zuul At Netflix",
      sourceUrl: "https://github.com/Netflix/zuul/wiki/How-We-Use-Zuul-At-Netflix",
    },
    {
      title: "REA와 SoundCloud: 화면마다 둔 BFF",
      scenario:
        "Sam Newman은 사용자 경험 하나마다 백엔드를 하나씩 두는 BFF를 REA와 SoundCloud에서 봤다고 적습니다. REA는 모바일 플랫폼마다 BFF를 두었고, SoundCloud는 iOS와 Android 청취자 앱이 BFF 하나를 함께 썼습니다. BFF로 들어온 호출 하나가 여러 마이크로서비스 호출로 이어지는 일이 흔하다고 설명합니다.",
      sourceLabel: "Sam Newman: Pattern: Backends For Frontends (2015)",
      sourceUrl: "https://samnewman.io/patterns/architectural/bff/",
    },
    {
      title: "Azure API Management: 주문 요약 집계",
      scenario:
        "주문 화면을 열면 API Management의 send-request 정책이 주문, 배송, 고객 프로필 서비스를 불러 응답 하나로 합칩니다. 백엔드 서비스는 클라이언트가 직접 접근할 수 없게 숨깁니다. 백엔드 하나가 실패하면 일부만 돌려줄지 전체를 실패시킬지를 정책에 명시하라고 권합니다.",
      sourceLabel: "Azure Architecture Center: Gateway Aggregation pattern",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-aggregation",
    },
  ],
  alternatives: [
    {
      name: "리버스 프록시",
      slug: "reverse-proxy",
      reason:
        "이 항목의 게이트웨이는 리버스 프록시에 API 기능을 더한 구성입니다. 경로 라우팅에 토큰 검사, 사용자별 요청 한도, 응답 집계를 더했습니다. 경로 라우팅과 TLS 종료만 필요하면 리버스 프록시로 충분합니다.",
    },
    {
      name: "서비스 메시",
      slug: "service-mesh",
      reason:
        "게이트웨이는 밖에서 들어오는 트래픽을, 서비스 메시는 서비스 사이 트래픽을 맡습니다. Istio도 메시에 드나드는 트래픽은 서비스 옆의 사이드카가 아니라 메시 가장자리의 게이트웨이 프록시로 다룹니다.",
    },
    {
      name: "레이트 리밋",
      slug: "rate-limiting",
      reason:
        "함께 씁니다. 모든 요청이 지나는 게이트웨이는 클라이언트별 요청 한도를 걸기 좋은 자리입니다. Envoy의 local rate limit은 기본으로 Envoy 프로세스마다 따로 셉니다.",
    },
    {
      name: "L4와 L7 로드 밸런서",
      slug: "l4-l7-load-balancer",
      reason:
        "게이트웨이 라우팅은 L7에서 요청을 보고 서비스를 고릅니다. Microsoft는 IP, 포트, 헤더, URL을 기준으로 할 수 있다고 적습니다. 연결만 나누면 되는 트래픽에는 L4 로드 밸런서로 충분합니다.",
    },
    {
      name: "마이크로서비스",
      slug: "microservices",
      reason:
        "함께 씁니다. 서비스 여러 개 앞에 입구 하나를 둬, 클라이언트가 서비스 구성을 몰라도 되게 합니다.",
    },
    {
      name: "퍼사드",
      slug: "facade",
      reason:
        "게이트웨이는 서비스 묶음 앞에 둔 퍼사드와 비슷합니다. Chris Richardson은 API 게이트웨이가 객체 설계의 퍼사드 패턴과 비슷하다고 설명합니다. 같은 프로세스 안의 모듈을 감출 때는 코드의 퍼사드로 충분합니다.",
    },
  ],
};
