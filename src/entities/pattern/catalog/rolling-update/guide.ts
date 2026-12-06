import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/rolling-update.tsv
// 수치는 research/verify/rolling-update에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (k3s v1.34.2, Go 1.26 앱 파드 4개, 부하는 노드에서 ClusterIP Service로 보냈습니다).
export const guide: PatternGuide = {
  whenToUse: [
    "운영 환경을 두 벌 띄우지 않고 무중단으로 배포하고 싶을 때. Kubernetes 튜토리얼은 롤링 업데이트가 파드를 새 파드로 조금씩 바꿔 중단 없이 업데이트한다고 설명합니다. 기록한 로컬 실행에서 maxSurge 1, maxUnavailable 0으로 바꾸는 동안 파드는 최대 5개였고, 시간 초과 2건 말고 다른 실패는 없었습니다. 시간 초과는 배포 없는 대조 실행에서도 30건 나왔고 원인을 확인하지 못해 따로 셉니다.",
    "새 버전과 옛 버전이 잠시 함께 요청을 받아도 될 때. 바꾸는 동안 두 버전이 같은 Service 뒤에서 요청을 나눠 받습니다. AWS는 롤백 안전성을 시험할 때 일부러 플릿의 절반에만 배포해 두 버전이 함께 도는 상태를 확인한다고 적습니다.",
    "교체 속도와 여유 자원을 숫자로 정하고 싶을 때. Kubernetes는 maxSurge로 더 띄울 파드 수를, maxUnavailable로 빠져도 되는 파드 수를 정합니다. Amazon ECS는 같은 일을 minimumHealthyPercent와 maximumPercent로, Nomad는 max_parallel로 정합니다.",
  ],
  whenNotToUse: [
    "두 버전이 서로의 데이터나 API를 읽을 수 없을 때. 기록한 로컬 실행에서 v2가 발급한 토큰을 v1 파드가 받으면 400으로 거절했고, 토큰을 받고 쓰는 2,000쌍 중 196쌍이 그렇게 실패했습니다. 먼저 두 버전이 함께 읽을 수 있는 형식으로 바꾸는 확장 후 축소가 필요합니다.",
    "새 버전에 문제가 있으면 바로 모두 되돌려야 할 때. 롤링 업데이트는 교체한 만큼만 새 버전에 노출하지만, 되돌릴 때도 같은 속도로 파드를 다시 바꿉니다. 트래픽만 옮겨 바로 되돌리려면 옛 환경을 남겨 두는 블루-그린 배포를 씁니다.",
    "파드가 레디니스 프로브와 종료 처리를 갖추지 못했을 때. 기록한 로컬 실행에서 레디니스 프로브를 빼자 warm-up 중인 v2 파드가 요청 423건에 503을 냈습니다. SIGTERM에 바로 종료하는 앱은 교체할 때마다 연결 거부와 끊김을 냈습니다.",
  ],
  cases: [
    {
      title: "Kubernetes Deployment",
      scenario:
        "Deployment의 기본 전략이 RollingUpdate이고 maxSurge와 maxUnavailable의 기본값은 25%입니다. 퍼센트는 maxSurge는 올림, maxUnavailable은 내림으로 파드 수가 되며, 둘 다 0일 수는 없습니다. 문서의 예에서 replicas 4개인 Deployment는 교체하는 동안 파드 3개에서 5개 사이를 유지합니다.",
      sourceLabel: "Kubernetes Docs: Deployments",
      sourceUrl: "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/",
    },
    {
      title: "Amazon ECS",
      scenario:
        "롤링 업데이트 배포에서 minimumHealthyPercent는 떠 있어야 하는 태스크의 하한, maximumPercent는 상한입니다. 원하는 태스크가 4개이고 minimumHealthyPercent가 50이면 새 태스크 2개를 띄우기 전에 옛 태스크 2개를 멈출 수 있습니다.",
      sourceLabel: "Amazon ECS Developer Guide: Deploy Amazon ECS services by replacing tasks",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-ecs.html",
    },
    {
      title: "HashiCorp Nomad",
      scenario:
        "update 블록의 max_parallel(기본 1)이 한 번에 바꾸는 할당 수를 정합니다. 새 할당은 헬스 체크를 통과한 뒤 min_healthy_time(기본 10s) 동안 건강해야 다음 할당을 바꾸고, auto_revert를 켜면 배포가 실패할 때 마지막 안정 버전으로 되돌립니다.",
      sourceLabel: "Nomad Docs: update block",
      sourceUrl: "https://developer.hashicorp.com/nomad/docs/job-specification/update",
    },
    {
      title: "AWS CodeDeploy",
      scenario:
        "EC2 인스턴스에 제자리 배포할 때 기본 설정 CodeDeployDefault.OneAtATime은 인스턴스 하나씩 새 리비전을 올립니다. HalfAtATime은 절반씩 올리고, 배포 설정의 최소 정상 호스트 수가 배포 중에 남아 있어야 하는 인스턴스 수를 정합니다.",
      sourceLabel: "AWS CodeDeploy: Working with deployment configurations",
      sourceUrl:
        "https://docs.aws.amazon.com/codedeploy/latest/userguide/deployment-configurations.html",
    },
  ],
  alternatives: [
    {
      name: "블루-그린 배포",
      slug: "blue-green",
      reason:
        "블루-그린은 환경을 하나 더 띄워 전환하고, 롤링 업데이트는 같은 자리에서 인스턴스를 차례로 바꿉니다. 블루-그린은 자원이 두 배 들지만 트래픽만 되돌려 바로 롤백할 수 있습니다.",
    },
    {
      name: "카나리 배포",
      slug: "canary-release",
      reason:
        "둘 다 점진적이지만 롤링은 교체 속도를, 카나리는 지표를 확인한 뒤 노출 비율을 조절합니다. 롤링 업데이트는 파드가 준비되면 다음 파드로 넘어가고, 오류율은 보지 않습니다.",
    },
    {
      name: "확장 후 축소",
      slug: "expand-contract",
      reason:
        "롤링 중에는 옛 버전과 새 버전이 같은 DB와 API를 함께 쓰므로 양쪽 모두 읽을 수 있는 형식이 필요합니다. 새 형식을 읽는 버전을 먼저 모두 내보낸 뒤에 새 형식으로 쓰기 시작합니다.",
    },
  ],
};
