import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/canary-release.tsv
// 수치는 research/verify/canary-release에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (nginx 1.30.8 split_clients 뒤 Go 1.26 앱 v1과 v2, 초당 400건, 사용자 5,000명).
export const guide: PatternGuide = {
  origin:
    "광부들은 유독 가스가 사람을 해치기 전에 알아채려고 카나리아를 갱도에 데려갔습니다. Danilo Sato는 Martin Fowler의 사이트에 쓴 글에서 카나리 배포라는 이름이 여기서 왔다고 설명합니다. 새 버전을 먼저 받는 소수 사용자가 그 카나리아 역할을 합니다.",
  whenToUse: [
    "새 버전의 문제를 일부 사용자에서 먼저 잡고 싶을 때. 기록한 로컬 실행에서 기존 버전은 오류 1%, 새 버전은 5%를 냈고 검사는 2초마다 했습니다. 새 버전을 모두에게 보내자 첫 검사인 2.0초까지 754명이 거쳤고, 5%에게만 보내자 4.0초에 롤백할 때까지 72명이 거쳤습니다.",
    "배포가 잦아 사람이 매번 지표를 볼 수 없을 때. Argo Rollouts는 분석이 실패하면 롤아웃을 중단하고 카나리 비중을 0으로 되돌립니다. Kayenta는 카나리와 기준 인스턴스의 지표를 통계 검정으로 비교해 점수를 냅니다.",
    "설정 변경도 바이너리처럼 위험할 때. Google SRE 워크북은 Google에서 장애 대부분이 바이너리나 설정 배포에서 시작됐다고 적습니다. Cloudflare는 2019년 WAF 규칙을 전체에 한 번에 내보내 27분 동안 서비스가 멈춘 뒤, 규칙도 다른 소프트웨어처럼 단계적으로 내보내기로 했습니다.",
  ],
  whenNotToUse: [
    "트래픽이 적어 카나리가 받는 요청이 몇 건뿐일 때. Google SRE 워크북은 질의 몇 건만 받고 카나리를 끝내면 쓸모 있는 신호가 없다고 합니다. 기록한 로컬 실행에서 1% 카나리는 판단에 필요한 50건을 모으는 데 12초에서 14초가 걸렸고, 기존 버전과 같은 오류 1%를 내는 새 버전도 다섯 번 중 두 번 롤백됐습니다.",
    "옛 버전과 새 버전이 함께 돌 수 없을 때. 카나리 동안 두 버전이 같은 DB와 서비스를 씁니다. Sato는 카나리 배포에서도 DB 변경에 주의가 필요하고, 병행 변경으로 두 버전을 함께 지원하라고 적습니다.",
    "사용자 반응의 차이를 재려고 할 때. Sato는 카나리가 회귀를 몇 분이나 몇 시간 안에 잡는 데 쓰이고, A/B 테스트는 통계적 유의성에 며칠이 걸린다며 둘을 섞지 말라고 합니다.",
  ],
  cases: [
    {
      title: "Google",
      scenario:
        "서비스 변경을 일부에, 정한 시간 동안 배포하고 평가합니다. 카나리와 기존 버전(control)의 지표를 나눠 보고, 지표로는 HTTP 응답 코드와 응답 지연을 먼저 씁니다. 한 번에 카나리 하나만 돌리라고 권하고, 단계를 지나면 다음 단계의 카나리 집단을 키웁니다.",
      sourceLabel: "Google SRE Workbook: Canarying Releases",
      sourceUrl: "https://sre.google/workbook/canarying-releases/",
    },
    {
      title: "Netflix와 Google: Kayenta",
      scenario:
        "운영 트래픽의 작은 일부, 예를 들어 1%를 카나리와 운영과 같은 코드로 새로 띄운 기준(baseline)에 보냅니다. 보통 각각 인스턴스 셋을 띄우고, 지표마다 통계 검정을 해 0에서 100점으로 합칩니다. Spinnaker의 판정기는 Mann-Whitney U 검정으로 카나리가 기준보다 유의하게 높거나 낮은지 가립니다.",
      sourceLabel: "Google Cloud Blog: Introducing Kayenta (2018)",
      sourceUrl:
        "https://cloud.google.com/blog/products/gcp/introducing-kayenta-an-open-automated-canary-analysis-tool-from-google-and-netflix",
    },
    {
      title: "Argo Rollouts",
      scenario:
        "setWeight 단계로 카나리에 보낼 트래픽 비율을, pause 단계로 기다릴 시간을 정합니다. 트래픽 라우터 없이 쓰면 레플리카 수로 비율을 어림합니다(레플리카 10개에 10%면 새 버전 파드 1개). 백그라운드 분석이 실패하면 롤아웃이 중단됩니다.",
      sourceLabel: "Argo Rollouts: Canary Deployment Strategy",
      sourceUrl: "https://argo-rollouts.readthedocs.io/en/stable/features/canary/",
    },
    {
      title: "AWS CodeDeploy",
      scenario:
        "Amazon ECS와 Lambda 배포에 canary 설정이 있습니다. CodeDeployDefault.ECSCanary10Percent5Minutes는 트래픽 10%를 먼저 옮기고 나머지 90%를 5분 뒤에 옮깁니다. linear 설정은 일정 간격마다 10%씩 옮깁니다.",
      sourceLabel: "AWS CodeDeploy: Working with deployment configurations",
      sourceUrl:
        "https://docs.aws.amazon.com/codedeploy/latest/userguide/deployment-configurations.html",
    },
    {
      title: "Cloudflare",
      scenario:
        "소프트웨어는 직원만 쓰는 DOG, 소수의 무료 고객이 쓰는 PIG, 유료와 무료 트래픽을 받는 PoP 세 곳의 Canary 단계를 지나야 전체에 나갑니다. 2019년 7월에는 WAF 규칙이 이 단계를 거치지 않고 몇 초 만에 전체로 퍼졌고, 이후 규칙도 같은 방식으로 단계적으로 내보내기로 했습니다.",
      sourceLabel: "Cloudflare Blog: Details of the Cloudflare outage on July 2, 2019",
      sourceUrl: "https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/",
    },
  ],
  alternatives: [
    {
      name: "블루-그린 배포",
      slug: "blue-green",
      reason:
        "둘 다 새 버전을 안전하게 내보내지만 블루-그린은 트래픽을 한 번에, 카나리는 비율을 늘려 가며 옮깁니다. AWS는 블루-그린의 green에 아주 적은 운영 트래픽을 먼저 보내는 것을 카나리 분석이라 부릅니다.",
    },
    {
      name: "롤링 업데이트",
      slug: "rolling-update",
      reason:
        "둘 다 점진적이지만 롤링은 인스턴스를 차례로 바꾸는 속도를, 카나리는 지표를 확인한 뒤 노출 비율을 조절합니다. Kubernetes 롤링 업데이트는 새 파드가 뜨기를 기다린 뒤 옛 파드를 지웁니다.",
    },
    {
      name: "피처 플래그",
      slug: "feature-flag",
      reason:
        "둘 다 일부에게 먼저 공개하지만 카나리는 배포한 버전 단위로, 피처 플래그는 기능 단위로 나눕니다. Sato는 Facebook이 모든 피처 플래그를 켠 버전을 직원에게 먼저 내보낸 것을 첫 카나리의 예로 듭니다.",
    },
    {
      name: "다크 런치",
      slug: "dark-launch",
      reason:
        "카나리는 일부 사용자에게 새 결과를 보여 주고, 다크 런치는 새 동작을 실제 사용자 요청으로 호출하되 사용자가 알아채지 못하게 합니다.",
    },
    {
      name: "잘못된 설정 배포",
      slug: "bad-config-push",
      reason:
        "설정 변경도 일부에만 먼저 적용해, 잘못된 값이 전체로 퍼지기 전에 멈춥니다. Google SRE 워크북은 바이너리와 설정 배포를 장애의 주된 시작점으로 꼽습니다.",
    },
  ],
};
