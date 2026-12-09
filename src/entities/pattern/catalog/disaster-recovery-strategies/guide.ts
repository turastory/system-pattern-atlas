import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/disaster-recovery-strategies.tsv
// 실행 기록: research/verify/disaster-recovery-strategies (PostgreSQL 17.12로 두 리전을 한 호스트에서
// 흉내 낸 로컬 실행; evidence/verify/disaster-recovery-strategies)
export const guide: PatternGuide = {
  whenToUse: [
    "리전 전체를 잃어도 서비스를 되살려야 할 때. AWS는 재해의 정의가 데이터센터 하나를 넘어 리전 전체에 이르거나 규제가 요구하면 파일럿 라이트, 웜 스탠바이, 멀티 사이트 액티브-액티브를 검토하라고 합니다. 데이터센터 하나의 장애만 대비한다면 잘 설계된 고가용 워크로드에는 백업 복원으로 충분할 수 있다고 설명합니다.",
    "RTO와 RPO가 정해져 있고 그에 맞는 비용을 고를 때. AWS는 네 전략을 비용과 복잡도가 늘고 RTO와 RPO가 줄어드는 순서로 나열합니다. 백업 복원은 RPO 몇 시간과 RTO 24시간 이하, 파일럿 라이트는 RPO 몇 분과 RTO 수십 분, 웜 스탠바이는 RPO 몇 초와 RTO 몇 분, 멀티 사이트 액티브-액티브는 RPO와 RTO를 0에 가깝게 낮춘다고 설명합니다.",
    "실수나 공격으로 데이터가 망가질 때도 대비해야 할 때. AWS는 연속 복제가 손상이나 삭제를 막지 못할 수 있어, 어느 전략이든 시점 복구가 되는 백업을 함께 두라고 합니다.",
  ],
  whenNotToUse: [
    "다중 가용 영역 배포로 위험이 충분히 줄어들 때. AWS는 한 리전의 가용 영역들이 대부분의 흔한 재해가 한 영역에만 영향을 주도록 떨어져 있어, 다중 가용 영역 구성만으로 위험 대비가 상당 부분 될 수 있다고 설명합니다. 데이터 거주 규제로 다른 리전을 쓸 수 없을 때도 있다고 덧붙입니다.",
    "복구 비용이 장애로 잃는 비용보다 클 때. AWS는 이 경우 규제 같은 다른 이유가 없으면 그 복구 수단을 두지 말라고 하고, 중요도가 낮은 워크로드에는 재해 복구를 두지 않는 것도 타당한 선택이라고 설명합니다.",
    "전환을 시험해 볼 수 없을 때. AWS는 계획하고 구현하고 시험한 전략이 없으면 복구 목표를 달성하기 어렵다고 설명합니다. 시험하지 않은 백업은 GitLab의 2017년 장애처럼 필요한 순간에 비어 있을 수 있습니다.",
  ],
  cases: [
    {
      title: "GitLab.com: 시험하지 않은 백업 (2017)",
      scenario:
        "운영 데이터베이스의 데이터를 지운 뒤 찾은 pg_dump 백업은 버전이 맞지 않아 비어 있었고, Azure 디스크 스냅숏은 켜져 있지 않았습니다. 6시간 전 LVM 스냅숏으로 복구했고 서비스는 약 18시간 멈췄습니다. GitLab은 개선의 초점을 재해 복구에 두겠다고 밝혔습니다.",
      sourceLabel: "GitLab: Postmortem of database outage of January 31",
      sourceUrl: "https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/",
    },
    {
      title: "GitHub: 리전을 넘은 자동 승격 (2018)",
      scenario:
        "43초 동안의 네트워크 단절 뒤 Orchestrator가 데이터베이스 주 서버를 미국 서부로 옮겼고, 동부에는 복제되지 않은 쓰기가 남았습니다. 갑자기 생긴 대륙 횡단 지연도 장애를 키웠습니다. GitHub은 서비스가 24시간 11분 저하된 뒤, 리전 경계를 넘는 주 서버 승격을 막도록 Orchestrator 설정을 바꾸겠다고 밝혔습니다.",
      sourceLabel: "GitHub Blog: October 21 post-incident analysis",
      sourceUrl: "https://blog.github.com/news-insights/company-news/oct21-post-incident-analysis/",
    },
    {
      title: "Amazon Aurora Global Database: write global",
      scenario:
        "모든 쓰기를 한 리전으로 보내고 다른 리전에 비동기로 복제합니다. 계획하지 않은 장애에서는 보조 리전을 승격하는 장애 조치를 하고, 이때 RPO는 보통 0이 아닌 몇 초입니다. 모든 클러스터가 정상일 때 하는 전환(switchover)은 먼저 동기화하므로 데이터를 잃지 않습니다.",
      sourceLabel:
        "Amazon Aurora User Guide: Using switchover or failover in Amazon Aurora Global Database",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html",
    },
    {
      title: "Amazon Route 53: DNS 장애 조치 레코드",
      scenario:
        "같은 이름에 PRIMARY와 SECONDARY 레코드를 두고 각각 헬스 체크를 붙입니다. 주 레코드가 비정상이고 보조가 정상이면 보조 레코드로 답합니다. 헬스 체크는 정해진 횟수(FailureThreshold, 기본 3)만큼 연속으로 실패해야 상태를 바꿉니다.",
      sourceLabel: "AWS CloudFormation: AWS::Route53::RecordSet",
      sourceUrl:
        "https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-route53-recordset.html",
    },
  ],
  alternatives: [
    {
      name: "복구 목표 시간과 복구 시점",
      slug: "rto-rpo",
      reason: "전략을 고르기 전에 정합니다. RTO와 RPO 목표가 어느 전략이면 충분한지 정합니다.",
    },
    {
      name: "다중 가용 영역 배포",
      slug: "multi-az",
      reason:
        "리전 안의 장애를 견딜 때 씁니다. 다중 가용 영역 배포는 리전 안의 장애를, 재해 복구 전략은 리전 전체의 장애를 다룹니다.",
    },
    {
      name: "액티브-패시브",
      slug: "active-passive",
      reason:
        "파일럿 라이트와 웜 스탠바이가 이 형태입니다. 평소에는 주 리전만 트래픽을 받고, 장애 때 대기 리전이 넘겨받습니다.",
    },
    {
      name: "액티브-액티브",
      slug: "active-active",
      reason:
        "가장 비싼 멀티 사이트 전략이 이 형태입니다. 모든 리전이 평소에도 트래픽을 받아, 장애 때 남은 리전이 이어 받습니다.",
    },
    {
      name: "게임 데이",
      slug: "game-day",
      reason: "함께 씁니다. 실제로 전환해 봐야 목표한 시간 안에 복구되는지 알 수 있습니다.",
    },
  ],
};
