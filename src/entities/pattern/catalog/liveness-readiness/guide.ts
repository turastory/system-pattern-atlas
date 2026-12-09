import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/liveness-readiness.tsv
// 실행 기록: research/verify/liveness-readiness (k3s v1.34.2, Go 1.26; evidence/verify/liveness-readiness)
export const guide: PatternGuide = {
  whenToUse: [
    "컨테이너를 재시작할 때와 트래픽에서만 뺄 때를 나눠야 할 때. 라이브니스 프로브가 실패하면 kubelet이 컨테이너를 재시작하고, 레디니스 프로브가 실패하면 파드가 Service의 EndpointSlice에서 빠질 뿐입니다. 이 항목의 기록에서 /readyz가 10초 동안 실패한 파드는 엔드포인트에서 빠졌다가 돌아왔고 재시작은 0번이었습니다.",
    "프로세스가 돌지만 진행하지 못하고 스스로 죽지도 않을 때. Kubernetes 문서는 교착 상태를 라이브니스 프로브의 예로 듭니다. 이 항목의 기록에서 /livez만 답하지 않고 /readyz는 계속 통과한 앱은 그동안 Ready로 남았고, 답이 없는 첫 프로브 뒤 3.20초에 새 컨테이너로 바뀌었습니다.",
    "시작에 오래 걸리는 앱일 때. 스타트업 프로브가 성공할 때까지 라이브니스와 레디니스 프로브는 돌지 않습니다. 이 항목의 기록에서 시작에 30초 걸리는 앱은 라이브니스 프로브만 있을 때 100초 동안 4번 재시작하며 Ready가 되지 못했고, 스타트업 프로브를 더하자 재시작 없이 Ready가 됐습니다.",
  ],
  whenNotToUse: [
    "라이브니스 프로브로 DB 같은 외부 의존성을 확인하려 할 때. 의존성 하나가 멈추면 모든 레플리카가 함께 재시작됩니다. 이 항목의 기록에서 40초 동안 의존성이 멈추자 파드 3개가 모두 12번 재시작했지만, 레디니스만 의존성을 확인한 쪽보다 트래픽이 빨리 돌아오지 않았습니다.",
    "문제가 생기면 프로세스가 스스로 죽을 때. Kubernetes 문서는 이런 경우 라이브니스 프로브가 꼭 필요하지 않다고 설명합니다. kubelet이 파드의 restartPolicy에 따라 알아서 재시작합니다.",
    "라이브니스와 레디니스를 같은 설정으로 둘 때. 둘이 같은 순간에 실패해, 트래픽에서 빠지는 동시에 재시작합니다. Kubernetes 문서는 같은 가벼운 엔드포인트를 쓰되 라이브니스의 failureThreshold를 더 높게 두는 방식을 흔한 패턴으로 소개합니다. 라이브니스가 늦게 실패하므로 파드는 강제 종료 전에 한동안 not-ready로 보입니다.",
  ],
  cases: [
    {
      title: "Kubernetes: 프로브 세 가지와 기본값",
      scenario:
        "kubelet은 세 프로브를 네 가지 방식으로 실행합니다. 스타트업, 라이브니스, 레디니스 프로브는 각각 exec, grpc, httpGet, tcpSocket 중 하나를 씁니다. 기본값은 periodSeconds 10초, timeoutSeconds 1초, failureThreshold 3, successThreshold 1이고, 라이브니스와 스타트업의 successThreshold는 1이어야 합니다. HTTP 프로브는 200 이상 400 미만을 성공으로 봅니다.",
      sourceLabel: "Kubernetes docs: Liveness, Readiness, and Startup Probes",
      sourceUrl: "https://kubernetes.io/docs/concepts/workloads/pods/probes/",
    },
    {
      title: "Spring Boot Actuator: liveness와 readiness 그룹",
      scenario:
        "Spring Boot는 라이브니스와 레디니스 엔드포인트를 따로 둡니다. /actuator/health/liveness와 /actuator/health/readiness입니다. 문서는 라이브니스 프로브가 외부 시스템의 헬스 체크에 기대면 안 된다고 설명합니다. DB나 외부 캐시가 실패하면 Kubernetes가 모든 인스턴스를 재시작해 연쇄 장애가 될 수 있기 때문입니다.",
      sourceLabel: "Spring Boot docs: Actuator Endpoints, Kubernetes Probes",
      sourceUrl: "https://docs.spring.io/spring-boot/reference/actuator/endpoints.html",
    },
    {
      title: "Zalando: 위험한 라이브니스 프로브",
      scenario:
        "Redis가 잠깐 멈추자 모든 파드가 down으로 표시됐습니다. Henning Jacobs는 Spring Data Redis의 기본 헬스 체크가 Redis 연결을 확인해서 생긴 일로 소개합니다. 레디니스 프로브는 항상 두고, 라이브니스 프로브는 쓸 이유가 분명할 때만 쓰라고 권합니다.",
      sourceLabel: "Henning Jacobs: Kubernetes Liveness Probes are Dangerous",
      sourceUrl: "https://srcco.de/posts/kubernetes-liveness-probes-are-dangerous.html",
    },
    {
      title: "Azure: 라이브니스와 레디니스 엔드포인트 나누기",
      scenario:
        "레디니스 엔드포인트만 의존성을 확인합니다. Azure Architecture Center의 ASP.NET Core 예제에서 /healthz/live는 의존성을 묻지 않고 프로세스가 답하면 200을 돌려줍니다. /healthz/ready는 Azure SQL Database와 Redis를 확인해 하나라도 실패하면 503을 돌려줍니다. 의존성 장애가 프로세스의 라이브니스 신호를 바꾸지 않게 하려는 구성입니다.",
      sourceLabel: "Azure Architecture Center: Health Endpoint Monitoring pattern",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/patterns/health-endpoint-monitoring",
    },
  ],
  alternatives: [
    {
      name: "헬스 체크",
      slug: "health-check",
      reason:
        "프로브가 쓰는 기법입니다. Kubernetes 프로브는 헬스 체크를 시작, 재시작, 트래픽 수신 용도로 나눠 부릅니다.",
    },
    {
      name: "하트비트",
      slug: "heartbeat",
      reason:
        "노드 단위 장애를 알아챌 때 씁니다. kubelet은 기본 10초마다 자기 노드의 Lease를 갱신하고, 노드 컨트롤러는 node-monitor-grace-period 동안 소식이 없는 노드의 Ready 조건을 Unknown으로 바꿉니다.",
    },
    {
      name: "정상 종료",
      slug: "graceful-shutdown",
      reason:
        "함께 씁니다. 파드를 지우면 EndpointSlice에서 그 엔드포인트의 ready 조건이 false가 되어 새 요청이 들어오지 않습니다.",
    },
    {
      name: "롤링 업데이트",
      slug: "rolling-update",
      reason:
        "함께 씁니다. Deployment는 새 파드가 Ready가 되어야 사용 가능한 파드로 세고, 그 수를 보며 옛 파드를 줄입니다.",
    },
  ],
};
