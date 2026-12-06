import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/blue-green.tsv
// 수치는 research/verify/blue-green에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (nginx 1.30.8 뒤 Go 1.26 앱 두 벌, 공유 DB는 PostgreSQL 17.12).
export const guide: PatternGuide = {
  origin:
    "Martin Fowler는 이 이름이 Daniel Terhorst-North와 Jez Humble에게서 나왔다고 적었습니다. 두 환경을 색 이름으로 부릅니다. Spinnaker는 1.30 릴리스에서 Netflix식 이름인 Kubernetes용 Red/Black 롤아웃 전략을 deprecated로 두고, 같은 동작의 Blue/Green 전략을 더했습니다.",
  whenToUse: [
    "배포하는 동안에도 요청이 실패하면 안 될 때. 기록한 로컬 실행에서 앱을 제자리에서 바꾸자 요청 2,000건 중 11건이 502로 실패했고, 두 환경을 띄워 두고 nginx reload로 바꾸자 0건이었습니다. 제자리 교체의 실패 구간은 새 버전이 뜨는 시간만큼 이어지고, 이 실행의 앱은 바로 뜨는 Go 바이너리였습니다.",
    "문제가 생기면 바로 되돌려야 할 때. 옛 환경이 그대로 남아 있어 라우터만 되돌리면 됩니다. AWS는 영향이 문제를 발견한 때부터 트래픽을 되돌릴 때까지로 줄어든다고 설명합니다. 기록한 로컬 실행에서는 되돌린 뒤 14.8ms 만에 보낸 요청부터 blue가 답했습니다.",
    "새 버전을 운영 환경에서 먼저 확인하고 싶을 때. Argo Rollouts는 preview 서비스로 새 버전에 시험 요청을 보내고, 전환 전 분석(prePromotionAnalysis)이 성공해야 트래픽을 옮깁니다.",
  ],
  whenNotToUse: [
    "두 버전이 같은 DB 스키마를 함께 읽을 수 없을 때. 전환 전후로 두 버전이 같은 DB를 읽습니다. 기록한 로컬 실행에서 green의 마이그레이션이 열 이름을 바꾸자, 아직 트래픽을 받던 blue는 요청 201건 중 200건을 실패했고 blue로 되돌린 뒤에도 299건 중 296건을 실패했습니다.",
    "운영 환경 두 벌을 띄울 자원이 없을 때. 전환하는 동안 두 환경이 함께 돕니다. AWS는 추가 자원을 준비하는 비용과 수고 때문에 전통적인 데이터 센터에서는 이 방식이 흔하지 않았다고 적었습니다.",
    "일부 사용자에게만 먼저 내보내고 싶을 때. 블루-그린은 트래픽을 한 번에 옮기므로, 새 버전에만 있는 문제는 전환하는 순간 모든 사용자에게 닿습니다. 비율을 나눠 옮기려면 카나리 배포를 씁니다.",
  ],
  cases: [
    {
      title: "Argo Rollouts",
      scenario:
        "active 서비스가 옛 버전으로 일반 트래픽을 보내고, preview 서비스가 새 ReplicaSet으로 시험 트래픽을 보냅니다. 승격하면 active 서비스가 새 버전을 가리키고, 노드의 iptables 변경이 퍼질 시간을 주려고 옛 ReplicaSet을 scaleDownDelaySeconds(기본 30초) 동안 남겨 둡니다.",
      sourceLabel: "Argo Rollouts: BlueGreen Deployment Strategy",
      sourceUrl: "https://argo-rollouts.readthedocs.io/en/stable/features/bluegreen/",
    },
    {
      title: "AWS CodeDeploy",
      scenario:
        "EC2 블루/그린 배포는 교체 환경에 배포한 뒤 트래픽을 한 번에, 절반씩, 또는 인스턴스 하나씩 옮기도록 정할 수 있습니다. Amazon ECS에서는 모두 한 번에 옮기거나, 10%를 먼저 옮기는 canary, 일정 간격마다 10%씩 옮기는 linear 설정을 고릅니다.",
      sourceLabel: "AWS CodeDeploy: Working with deployment configurations",
      sourceUrl:
        "https://docs.aws.amazon.com/codedeploy/latest/userguide/deployment-configurations.html",
    },
    {
      title: "Cloud Foundry",
      scenario:
        "원래 URL 라우트를 새 앱(Green)에도 연결하면 라우터가 Blue와 Green 사이에 트래픽을 나눕니다. 그다음 Blue에서 라우트를 떼면 모든 트래픽이 Green으로 갑니다. 문서는 두 버전이 쓰는 DB를 앞뒤로 호환되게 하라고 권합니다.",
      sourceLabel: "Cloud Foundry Docs: Using blue-green deployment to reduce downtime and risk",
      sourceUrl: "https://docs.cloudfoundry.org/devguide/deploy-apps/blue-green.html",
    },
    {
      title: "Amazon Route 53",
      scenario:
        "DNS 별칭 레코드를 green 환경으로 바꿔 트래픽을 옮기거나, 가중치로 일부만 먼저 옮깁니다. AWS 백서는 DNS TTL과 DNS를 오래 캐시하는 클라이언트 때문에 일부 세션이 옛 환경에 남을 수 있어, 되돌리는 속도를 따져야 한다고 적습니다.",
      sourceLabel:
        "AWS Whitepaper: Blue/Green Deployments on AWS, Update DNS routing with Amazon Route 53",
      sourceUrl:
        "https://docs.aws.amazon.com/whitepapers/latest/blue-green-deployments/update-dns-routing-with-amazon-route-53.html",
    },
  ],
  alternatives: [
    {
      name: "카나리 배포",
      slug: "canary-release",
      reason:
        "둘 다 새 버전을 안전하게 내보내지만, 블루-그린은 트래픽을 한 번에 옮기고 카나리는 비율을 늘려 가며 옮깁니다. AWS는 green으로 전부 옮기기 전에 아주 적은 운영 트래픽을 보내 확인하는 것을 카나리 분석이라 부릅니다.",
    },
    {
      name: "롤링 업데이트",
      slug: "rolling-update",
      reason:
        "블루-그린은 환경을 하나 더 띄워 전환하고, 롤링 업데이트는 같은 자리에서 인스턴스를 차례로 바꿉니다. Kubernetes는 새 파드가 뜨기를 기다린 뒤 옛 파드를 지우며 파드를 조금씩 교체합니다.",
    },
    {
      name: "확장 후 축소",
      slug: "expand-contract",
      reason:
        "블루와 그린이 DB를 함께 쓰면 전환 전후 두 버전이 모두 읽을 수 있는 스키마가 필요합니다. 기록한 로컬 실행에서 열을 더하고 복사하는 마이그레이션은 전환과 되돌리기 내내 실패가 0건이었습니다.",
    },
    {
      name: "롤백",
      slug: "rollback",
      reason:
        "옛 환경을 그대로 남겨 두므로 트래픽만 되돌리면 롤백이 끝납니다. 옛 환경을 내린 뒤에는 다시 배포해야 합니다.",
    },
  ],
};
