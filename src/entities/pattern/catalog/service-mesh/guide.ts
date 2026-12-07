import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/service-mesh.tsv
// 실행 기록: research/verify/service-mesh (Envoy 1.36.4 사이드카, 컨트롤 플레인 없음;
// evidence/verify/service-mesh)
export const guide: PatternGuide = {
  whenToUse: [
    "여러 언어의 서비스에 같은 통신 정책을 걸어야 할 때. 사이드카는 앱의 언어와 무관하게 재시도, 타임아웃, 암호화를 같은 방식으로 줍니다. Microsoft는 앱이 여러 언어와 프레임워크를 쓸 때 사이드카 패턴을 쓰라고 하고, Lyft는 PHP, Python, Node, Go를 함께 쓰다가 모든 서비스가 Envoy를 거쳐 통신하는 구조로 옮겼습니다.",
    "앱을 고치지 않고 서비스 사이 통신을 암호화하고 호출자를 확인해야 할 때. Istio와 Linkerd는 사이드카끼리 상호 TLS를 맺고, Linkerd는 메시 안 파드 사이 TCP에 이를 기본으로 켭니다. 이 항목의 기록에서 인증서 없는 호출은 사이드카가 거절했고, back 앱은 헤더로 호출자의 SPIFFE URI를 받았습니다.",
    "서비스 코드 수정 없이 요청 단위 지표가 필요할 때. Istio는 클러스터 안 모든 트래픽의 지표, 로그, 트레이스를 서비스 코드를 거의 바꾸지 않고 얻는다고 설명합니다. 이 항목의 기록에서 front 사이드카는 재시도 232번과 재시도 성공 192번을 셌습니다.",
  ],
  whenNotToUse: [
    "서비스가 적고 언어가 하나일 때. Microsoft는 언어별 라이브러리가 더 깊이 통합되고 네트워크 부담이 적으며, 앱이 작으면 인스턴스마다 둔 사이드카의 자원이 격리의 이득보다 클 수 있다고 설명합니다.",
    "호출마다 지연을 아주 아껴야 할 때. 모든 호출이 사이드카 두 개를 더 지납니다. 이 항목의 기록에서 GET의 p50이 직접 0.096ms, 사이드카 두 개와 mTLS를 거치면 0.342ms였고, 사이드카 하나가 15.66MiB를 썼습니다. 한 머신에서 한 번 돌린 값입니다.",
    "앱이 이미 재시도하는데 메시 재시도를 더할 때. Istio는 HTTP 요청을 기본으로 두 번 재시도하고, 앱의 재시도와 독립적으로 돌아 충돌할 수 있다고 경고합니다. 이 항목의 기록에서 back이 멈춘 동안 호출 100건이 back에 900번 닿았습니다.",
    "플랫폼이나 사이드카 없는 데이터 플레인이 같은 기능을 줄 때. Microsoft는 플랫폼이 이미 그 기능을 주면 사이드카가 불필요한 복잡도를 더하고, 사이드카 없는 데이터 플레인은 인스턴스마다 프록시를 두는 자원 부담을 피한다고 설명합니다. Istio는 노드마다 L4 프록시를 두는 앰비언트 모드를 제공합니다.",
  ],
  cases: [
    {
      title: "Lyft: 모든 서비스 옆의 Envoy",
      scenario:
        "Lyft의 서비스는 모두 Envoy를 거쳐 서로를 부르고, Envoy는 각 서비스 옆에서 localhost로 돕니다. 여러 언어와 프레임워크, 서비스마다 다른 관측, 다 구현되지 않은 재시도와 타임아웃이 이유였습니다. 수백 개의 마이크로서비스, 1만 대 규모의 호스트, 초당 500만에서 1,000만 건의 메시 요청을 처리하고, 트레이스를 서비스 사이 빈틈 없이 100% 모았다고 밝혔습니다.",
      sourceLabel: "InfoQ: Lyft's Envoy, Embracing a Service Mesh (QCon New York 2018)",
      sourceUrl: "https://www.infoq.com/news/2018/07/qcon-klein-service-mesh",
    },
    {
      title: "Istio: 데이터 플레인과 istiod",
      scenario:
        "Istio의 데이터 플레인은 사이드카로 배치한 Envoy 프록시들이고, 이들이 마이크로서비스 사이의 모든 통신을 중개합니다. Envoy는 동적 서비스 디스커버리, 부하 분산, TLS 종료, 서킷 브레이커, 헬스 체크, 비율 기반 트래픽 분할, 풍부한 지표를 맡습니다. 컨트롤 플레인 istiod는 서비스 디스커버리, 설정, 인증서 관리를 맡고 인증 기관 역할도 합니다.",
      sourceLabel: "Istio docs: Architecture",
      sourceUrl: "https://istio.io/latest/docs/ops/deployment/architecture/",
    },
    {
      title: "Linkerd: Rust 마이크로 프록시와 자동 mTLS",
      scenario:
        "Linkerd는 각 서비스 인스턴스 옆에 Rust로 쓴 가벼운 마이크로 프록시를 둡니다. 메시 안 파드 사이 TCP 트래픽에 상호 TLS를 자동으로 켜고, 프록시 인증서는 24시간 뒤 만료되며 자동으로 갱신되고 파드의 ServiceAccount에 묶입니다.",
      sourceLabel: "Linkerd docs: Automatic mTLS",
      sourceUrl: "https://linkerd.io/2-edge/features/automatic-mtls/",
    },
    {
      title: "Envoy: 프로세스 밖 구조",
      scenario:
        "Envoy는 모든 애플리케이션 서버 옆에서 도는 독립 프로세스로 설계됐고, Envoy들이 앱에 투명한 통신 메시를 이룹니다. 서비스 사이 배치에서 앱은 localhost의 송신 리스너로 다른 서비스를 부르고, 원격 Envoy는 수신 리스너로 들어옵니다. 앱은 로컬 Envoy만 알면 되고 네트워크 구성을 몰라도 됩니다.",
      sourceLabel: "Envoy docs: What is Envoy (v1.36.4)",
      sourceUrl: "https://www.envoyproxy.io/docs/envoy/v1.36.4/intro/what_is_envoy",
    },
  ],
  alternatives: [
    {
      name: "리버스 프록시",
      slug: "reverse-proxy",
      reason:
        "사이드카는 서비스 인스턴스마다 하나씩 붙은 프록시입니다. 경계에 하나 두는 리버스 프록시는 바깥에서 들어오는 요청만 맡습니다.",
    },
    {
      name: "API 게이트웨이",
      slug: "api-gateway",
      reason:
        "게이트웨이는 외부에서 들어오는 트래픽을, 서비스 메시는 서비스 사이 트래픽을 맡습니다. 둘을 함께 두는 경우가 많습니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "앱의 라이브러리로 재시도하면 코드에서 정책이 보이고 사이드카가 필요 없습니다. 메시와 앱 중 한 층에만 두지 않으면 시도 수가 곱해집니다.",
    },
    {
      name: "서비스 디스커버리",
      slug: "service-discovery",
      reason:
        "함께 씁니다. 사이드카는 디스커버리로 받은 엔드포인트 목록에 부하를 나누고, Istio에서는 istiod가 이를 나눠 줍니다.",
    },
    {
      name: "TLS 핸드셰이크",
      slug: "tls-handshake",
      reason:
        "함께 씁니다. 사이드카끼리의 상호 TLS도 같은 핸드셰이크를 거치고, 양쪽이 인증서를 낸다는 점만 다릅니다.",
    },
  ],
};
