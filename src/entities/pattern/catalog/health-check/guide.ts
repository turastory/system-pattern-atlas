import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/health-check.tsv
// 실행 기록: research/verify/health-check (Envoy 1.36.4, Go 1.26; evidence/verify/health-check)
export const guide: PatternGuide = {
  whenToUse: [
    "로드 밸런서가 요청을 보낼 인스턴스를 골라야 할 때. Envoy, AWS ALB, Azure App Service 같은 로드 밸런서와 플랫폼은 헬스 체크에 실패한 인스턴스를 요청 대상에서 뺍니다. 사람이 손대지 않아도 죽은 인스턴스로 가는 요청이 멈춥니다.",
    "인스턴스가 처리할 수 없는 요청을 받기 전에 빼야 할 때. 깊은 헬스 체크는 요청에 필요한 의존성까지 확인합니다. 이 항목의 기록에서 DB 연결이 끊긴 호스트를 /healthz만 묻는 검사는 빼지 못해 쓰기 54건이 실패했고, DB까지 묻는 검사는 0.94초에 빼서 6건만 실패했습니다.",
    "감지 속도와 오탐 사이를 숫자로 고를 수 있을 때. 간격, timeout, 연속 실패 수가 그 균형을 정합니다. 이 항목의 기록에서 연속 실패 3번은 2.96초, 1번은 0.97초에 죽은 호스트를 뺐습니다.",
  ],
  whenNotToUse: [
    "헬스 체크와 다른 경로에서 요청이 실패할 때. 헬스 체크가 통과해도 실제 요청은 실패할 수 있습니다. AWS Builders' Library는 렌더링 프로세스가 돌고 응답하는지는 확인했지만 올바르게 응답하는지는 확인하지 못한 헬스 체크를 예로 듭니다. 실제 응답으로 판단하는 이상치 감지를 함께 씁니다.",
    "공유 의존성을 깊은 헬스 체크에 넣고 fail open이 없을 때. 그 의존성이 멈추면 모든 인스턴스가 함께 빠집니다. 이 항목의 기록에서 Envoy의 panic threshold를 0으로 두자 DB가 필요 없는 읽기 요청도 80건 중 61건이 실패했습니다.",
    "검사 자체가 무거울 때. Azure Architecture Center는 검사에서 처리를 많이 하면 애플리케이션에 부하를 주고, 모니터링 시스템의 timeout을 넘겨 인스턴스가 사용 불가로 표시될 수 있다고 설명합니다. 깊은 검사는 의존성마다 timeout을 두고 짧게 끝냅니다.",
  ],
  cases: [
    {
      title: "Envoy: 액티브 헬스 체크와 panic threshold",
      scenario:
        "Envoy는 연속 실패 수로 호스트를 뺍니다. 호스트를 interval마다 검사하고 unhealthy_threshold번 연속 실패하면 뺍니다. 기대한 상태 코드(기본 200)가 아닌 응답은 retriable_statuses에 넣지 않는 한 바로 unhealthy로 처리합니다. 건강한 호스트가 panic threshold(기본 50%)보다 적으면 모든 호스트에 부하를 나눕니다.",
      sourceLabel: "Envoy docs: HealthCheck (v1.36.4)",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/core/v3/health_check.proto",
    },
    {
      title: "AWS Application Load Balancer: 대상 그룹 헬스 체크",
      scenario:
        "ALB는 정상 대상에만 요청을 보냅니다. instance, ip 대상의 기본값은 30초 간격, 5초 timeout, 연속 실패 2번에 제외, 연속 성공 5번에 복귀이고 성공 코드는 200입니다. 대상 그룹의 대상이 모두 비정상이면 상태와 상관없이 모든 대상에 요청을 보냅니다(fail open).",
      sourceLabel: "AWS docs: Health checks for Application Load Balancer target groups",
      sourceUrl:
        "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html",
    },
    {
      title: "Amazon: 헬스 체크의 깊이와 fail open",
      scenario:
        "AWS Builders' Library는 헬스 체크를 깊이로 나눕니다. 라이브니스, 로컬, 의존성 헬스 체크입니다. 의존성 헬스 체크는 연쇄 장애를 부를 수 있습니다. NLB, ALB, Route 53처럼 모든 서버가 실패하면 fail open하는 로드 밸런서는 의존성 헬스 체크를 안전하게 쓰도록 돕지만, Amazon 팀들은 빠르게 반응하는 로드 밸런서 헬스 체크를 로컬 헬스 체크로 제한하는 편이라고 설명합니다. 과부하 상황에서는 서버가 일반 작업보다 헬스 체크를 우선해야 한다고 설명합니다.",
      sourceLabel: "AWS Builders' Library: Implementing health checks",
      sourceUrl:
        "https://builder.aws.com/content/3Ev53O39izHCtWLzp4XU6t8PC1O/implementing-health-checks",
    },
    {
      title: "Azure App Service: Health check",
      scenario:
        "App Service는 인스턴스마다 1분 간격으로 묻습니다. 지정한 경로의 200에서 299 응답을 정상으로 봅니다. 정해진 횟수만큼 연속 실패한 인스턴스는 부하 분산에서 뺄 수 있지만, 모든 인스턴스가 비정상이면 모두를 빼지는 않습니다.",
      sourceLabel: "Azure Architecture Center: Health Endpoint Monitoring pattern",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/patterns/health-endpoint-monitoring",
    },
  ],
  alternatives: [
    {
      name: "하트비트",
      slug: "heartbeat",
      reason:
        "대상이 스스로 살아 있다고 알릴 수 있을 때 씁니다. 헬스 체크는 밖에서 묻고 하트비트는 대상이 스스로 알린다는 방향이 다릅니다.",
    },
    {
      name: "이상치 감지",
      slug: "outlier-detection",
      reason:
        "따로 묻지 않고 실제 요청의 결과로 나쁜 호스트를 뺄 때 씁니다. 헬스 체크가 보지 못하는 요청 경로의 실패를 잡습니다.",
    },
    {
      name: "회색 장애",
      slug: "gray-failure",
      reason:
        "헬스 체크는 통과하는데 요청이 실패하는 장애입니다. 헬스 체크만으로 막을 수 없는 경우를 이 항목에서 다룹니다.",
    },
    {
      name: "라이브니스와 레디니스 프로브",
      slug: "liveness-readiness",
      reason:
        "Kubernetes에서 함께 씁니다. 헬스 체크를 재시작용, 트래픽 수신용, 시작 대기용으로 나눠 부릅니다.",
    },
    {
      name: "서비스 디스커버리",
      slug: "service-discovery",
      reason:
        "함께 씁니다. Consul의 DNS 인터페이스는 헬스 체크에 실패한 서비스 인스턴스를 조회 결과에서 뺍니다.",
    },
  ],
};
