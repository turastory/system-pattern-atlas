import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/l4-l7-load-balancer.tsv
// 실행 기록: research/verify/l4-l7-load-balancer (Envoy 1.36.4, Go; evidence/verify/l4-l7-load-balancer)
export const guide: PatternGuide = {
  whenToUse: [
    "지연과 처리 비용이 가장 중요할 때는 L4. gRPC 블로그는 L3/L4 로드 밸런서가 처리를 아주 적게 해서 L7보다 지연을 덜 더하고 비용도 적다고 설명합니다. 이 항목의 기록에서 지연 중앙값은 L4가 0.26ms, L7이 0.39ms였습니다.",
    "연결마다 부하가 크게 다를 때는 L7. gRPC 블로그는 연결마다 RPC 부하가 크게 다르면 애플리케이션 수준 로드 밸런서를 쓰라고 권합니다. 이 항목의 기록에서 연결 4개를 L4로 나누자 한 백엔드가 요청의 절반을 받았고, L7은 셋에 고르게 나눴습니다.",
    "경로나 헤더로 보내는 곳을 나눠야 할 때는 L7. AWS Application Load Balancer는 리스너 규칙을 우선순위대로 평가해 대상 그룹을 고릅니다. 이 항목의 Envoy 설정은 /api/에만 5xx 재시도를 둡니다.",
    "응답 상태 코드로 재시도해야 할 때는 L7. L4는 응답을 바이트로 옮길 뿐이라 상태 코드를 보지 못합니다. 이 항목의 기록에서 한 백엔드가 503만 돌려줄 때 L4는 그 연결의 요청 200개를 모두 실패했고, L7 재시도는 클라이언트 하나가 보낸 200개를 모두 살렸습니다.",
  ],
  whenNotToUse: [
    "HTTP/2나 gRPC의 오래 사는 연결을 L4로만 나눌 때. Kubernetes 블로그는 gRPC가 연결 하나에 모든 요청을 다중화하므로 연결 단위 분산으로는 모든 요청이 한 파드에 고정된다고 설명합니다. 요청 단위로 나누는 L7 프록시나 클라이언트 쪽 분산이 필요합니다.",
    "백엔드가 기대하지 않는 포트에 PROXY 프로토콜을 켤 때. HAProxy의 명세는 받는 쪽이 이 헤더를 기대하도록 설정하고 있는지 추측하지 말라고 합니다. AWS는 헤더를 해석하지 못하는 대상이 실패하고 헬스 체크에서도 떨어질 수 있다고 경고합니다.",
    "L7 재시도만 켜고 동시 재시도 한도를 보지 않을 때. Envoy는 클러스터의 동시 재시도를 max_retries(기본 3개)로 제한합니다. 이 항목의 기록에서 클라이언트 4개가 동시에 보내자 넘친 재시도 130번이 그대로 실패했습니다.",
  ],
  cases: [
    {
      title: "AWS: Network Load Balancer와 Application Load Balancer",
      scenario:
        "NLB는 연결을, ALB는 요청을 나눕니다. NLB는 프로토콜, 출발지와 목적지의 IP와 포트, TCP 시퀀스 번호로 만든 흐름 해시로 대상을 고르고 TCP 연결 하나를 끝날 때까지 한 대상에 보냅니다. ALB는 요청마다 리스너 규칙을 우선순위대로 평가하고 기본으로 라운드 로빈을 쓰며, 여러 클라이언트의 요청을 백엔드 연결 하나로 보낼 수 있습니다.",
      sourceLabel: "AWS docs: How Elastic Load Balancing works",
      sourceUrl:
        "https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html",
    },
    {
      title: "Kubernetes: gRPC와 연결 단위 분산",
      scenario:
        "gRPC 요청이 한 파드에 고정됩니다. gRPC는 HTTP/2 위에서 동작하고, HTTP/2는 오래 사는 TCP 연결 하나에 모든 요청을 다중화합니다. Kubernetes가 제공하는 연결 단위 분산으로는 연결이 맺어진 뒤 더 나눌 것이 없으므로, 요청 단위 분산으로 옮겨야 한다고 설명합니다.",
      sourceLabel: "Kubernetes blog: gRPC Load Balancing on Kubernetes without Tears (2018)",
      sourceUrl:
        "https://kubernetes.io/blog/2018/11/07/grpc-load-balancing-on-kubernetes-without-tears/",
    },
    {
      title: "gRPC: 프록시 로드 밸런서의 L3/L4와 L7",
      scenario:
        "gRPC 블로그는 두 수준을 비교합니다. L3/L4는 TCP 연결을 끝내고 고른 백엔드로 새 연결을 열어 HTTP/2와 gRPC 프레임을 그대로 복사합니다. L7은 HTTP/2를 종료하고 해석해 클라이언트 하나의 스트림을 여러 백엔드에 나눕니다. 지연이 가장 중요하면 L3/L4, 연결마다 RPC 부하가 크게 다르면 L7을 권합니다.",
      sourceLabel: "gRPC blog: gRPC Load Balancing (2017)",
      sourceUrl: "https://grpc.io/blog/grpc-load-balancing/",
    },
    {
      title: "Google: Maglev 네트워크 로드 밸런서",
      scenario:
        "Google은 2008년부터 소프트웨어 L4 로드 밸런서 Maglev로 트래픽을 받습니다. 같은 연결의 패킷을 같은 백엔드로 보내려고 일관 해싱과 연결 추적을 함께 씁니다. 응답은 Maglev를 거치지 않고 Direct Server Return으로 돌아가며, Maglev 한 대가 작은 패킷으로 10Gbps 링크를 채울 수 있습니다.",
      sourceLabel:
        "Eisenbud et al.: Maglev, A Fast and Reliable Software Network Load Balancer (NSDI 2016)",
      sourceUrl: "https://www.usenix.org/system/files/conference/nsdi16/nsdi16-paper-eisenbud.pdf",
    },
  ],
  alternatives: [
    {
      name: "리버스 프록시",
      slug: "reverse-proxy",
      reason:
        "L7 로드 밸런서는 여러 대상에 나눠 주는 리버스 프록시라서 둘의 차이가 자주 묻힙니다. 클라이언트 주소 헤더, 버퍼링, timeout 같은 프록시 동작은 그 항목에서 다룹니다.",
    },
    {
      name: "부하 분산 알고리즘",
      slug: "lb-algorithms",
      reason:
        "함께 씁니다. L4와 L7은 무엇을 단위로 고를지 정하고, 라운드 로빈이나 최소 요청 같은 알고리즘은 그 단위를 어느 대상에 보낼지 정합니다.",
    },
    {
      name: "헬스 체크",
      slug: "health-check",
      reason:
        "함께 씁니다. 헬스 체크에 실패한 대상에는 트래픽을 보내지 않습니다. 상태 코드를 보지 못하는 L4에서는 망가진 대상을 빼는 수단이 헬스 체크입니다.",
    },
    {
      name: "TLS 핸드셰이크",
      slug: "tls-handshake",
      reason:
        "HTTPS를 L7에서 나누려면 로드 밸런서가 TLS를 끝내고 요청을 해석해야 하므로 클라이언트와 직접 핸드셰이크합니다. L4는 암호화된 바이트를 그대로 넘길 수 있습니다.",
    },
    {
      name: "스티키 세션",
      slug: "sticky-session",
      reason:
        "같은 사용자의 요청을 같은 서버로 계속 보낼 때 씁니다. 쿠키 기반 고정은 HTTP를 해석하는 L7 로드 밸런서가 해야 합니다.",
    },
  ],
};
