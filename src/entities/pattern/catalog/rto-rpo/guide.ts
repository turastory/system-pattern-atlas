import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/rto-rpo.tsv
// 실행 기록: research/verify/rto-rpo (PostgreSQL 17.12로 두 리전을 한 호스트에서 흉내 낸 로컬 실행; evidence/verify/rto-rpo)
export const guide: PatternGuide = {
  whenToUse: [
    "장애 대비에 돈을 얼마나 쓸지 정해야 할 때. AWS는 비즈니스 영향 분석으로 워크로드를 얼마나 빨리 되살려야 하고 데이터를 얼마나 잃어도 되는지 정하라고 합니다. 그 답이 RTO와 RPO이고, 둘이 재해 복구 전략을 고르는 기준이 됩니다.",
    "백업 주기나 복제 방식을 고를 때. AWS는 백업을 얼마나 자주 하는지가 달성할 수 있는 복구 시점을 정한다고 설명합니다. PostgreSQL 문서는 비동기 복제에서 잃는 데이터가 장애 조치 순간의 복제 지연에 비례한다고 설명합니다.",
    "복구 절차가 목표를 지키는지 시험할 때. Google Cloud는 재해 복구 계획을 만든 뒤 정기적으로 시험하고 계획을 고치라고 권합니다. 시험에서 잰 복구 시간과 잃은 데이터를 RTO, RPO와 비교합니다.",
  ],
  whenNotToUse: [
    "목표를 높게 잡는 것 자체가 목적일 때. AWS는 필요보다 엄격한 전략은 쓸데없는 비용이 든다고 하고, 복구 비용이 장애나 손실의 비용보다 크면 규제 같은 다른 이유가 없는 한 그 복구 수단을 두지 말라고 합니다.",
    "데이터 손상이나 삭제까지 복제로 막으려 할 때. AWS는 연속 복제가 손상이나 삭제를 함께 옮길 수 있어, 시점 복구가 되는 백업이 따로 필요하다고 설명합니다. 이때 복구 시점은 손상을 발견하기 전의 어느 시점이 됩니다.",
    "워크로드마다 다른 목표를 하나로 묶을 때. AWS는 비즈니스 영향이 시점에 따라 달라질 수 있다고 하고, 급여 시스템이 지급 직전과 직후에 다른 예를 듭니다. 목표는 워크로드와 상황마다 따로 정합니다.",
  ],
  cases: [
    {
      title: "GitLab.com: 6시간 전 스냅숏으로 복구 (2017)",
      scenario:
        "운영 데이터베이스의 데이터를 실수로 지운 뒤 pg_dump 백업은 버전이 맞지 않아 비어 있었고, 디스크 스냅숏은 켜져 있지 않았습니다. GitLab은 장애 6시간 전에 만든 LVM 스냅숏으로 복구했고, 그 사이에 만들어진 프로젝트 약 5,000개, 댓글 약 5,000개, 사용자 약 700명의 데이터를 잃었습니다. 서비스는 약 18시간 멈췄고, 백업 절차를 정기적으로 시험하는 담당자가 없었던 것이 원인으로 꼽혔습니다.",
      sourceLabel: "GitLab: Postmortem of database outage of January 31",
      sourceUrl: "https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/",
    },
    {
      title: "GitHub: 복구 시간보다 데이터 정합성을 택한 장애 (2018)",
      scenario:
        "43초 동안의 네트워크 단절 뒤 Orchestrator가 쓰기를 미국 서부의 데이터베이스로 옮겼고, 동부에는 서부로 복제되지 않은 쓰기가 남았습니다. GitHub은 복구 시간보다 데이터 정합성을 우선해 백업에서 복원하는 길을 골랐고, 수 테라바이트를 복원하느라 몇 시간이 걸려 서비스가 24시간 11분 동안 저하됐습니다.",
      sourceLabel: "GitHub Blog: October 21 post-incident analysis",
      sourceUrl: "https://blog.github.com/news-insights/company-news/oct21-post-incident-analysis/",
    },
    {
      title: "Amazon Aurora PostgreSQL: RPO를 넘으면 커밋을 막는 설정",
      scenario:
        "Aurora global database는 리전 사이 복제가 비동기라 장애 조치의 RPO가 보통 초 단위입니다. rds.global_db_rpo로 RPO를 정하면, 모든 보조 클러스터의 RPO 지연이 그 값을 넘을 때 주 클러스터의 트랜잭션 커밋을 막습니다. 값은 20초부터 정할 수 있습니다.",
      sourceLabel:
        "Amazon Aurora User Guide: Using switchover or failover in Amazon Aurora Global Database",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html",
    },
  ],
  alternatives: [
    {
      name: "재해 복구 전략",
      slug: "disaster-recovery-strategies",
      reason:
        "RTO와 RPO를 정한 다음에 고릅니다. 백업 복원, 파일럿 라이트, 웜 스탠바이, 멀티 사이트 순으로 비용이 늘고 RTO와 RPO가 줄어듭니다.",
    },
    {
      name: "반동기 복제",
      slug: "semi-sync-replication",
      reason:
        "RPO를 0에 가깝게 낮출 때 씁니다. MySQL 반동기 복제는 복제본 하나가 받았다고 확인한 뒤에 커밋을 돌려줍니다.",
    },
    {
      name: "복제 지연",
      slug: "replication-lag",
      reason:
        "비동기 복제에서 RPO를 정하는 값입니다. 장애 순간 복제본이 받지 못한 만큼을 잃습니다.",
    },
    {
      name: "평균 복구 시간",
      slug: "mttr",
      reason:
        "실제 장애에서 잰 복구 시간의 평균입니다. RTO는 미리 정한 목표이고, MTTR은 측정한 결과입니다.",
    },
  ],
};
