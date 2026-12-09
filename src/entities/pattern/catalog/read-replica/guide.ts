import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/read-replica.tsv
// 실행 기록: research/verify/read-replica (PostgreSQL 17.12, evidence/verify/read-replica)
export const guide: PatternGuide = {
  whenToUse: [
    "읽기가 쓰기보다 훨씬 많을 때. Amazon RDS는 읽기 복제본으로 쿼리를 보내 프라이머리의 부하를 줄이고, 읽기가 많은 워크로드를 인스턴스 한 대의 용량 너머로 늘린다고 설명합니다. GitHub도 MySQL 프라이머리 하나에 쓰고 복제본들에서 읽습니다.",
    "조금 옛 값이어도 되는 읽기가 많을 때. 복제본은 변경을 비동기로 받아 프라이머리보다 늦습니다. 이 항목의 실행에서 2초 늦게 재생한 복제본의 읽기는 프라이머리보다 주문 19건 뒤였습니다(PostgreSQL 17.12).",
    "분석이나 리포트 쿼리를 프라이머리에서 떼어 낼 때. PostgreSQL 문서는 분석 쿼리용 대기 서버라면 쿼리를 위해 재생을 몇 시간 미루거나 끝까지 기다리게 둘 수 있다고 설명합니다.",
  ],
  whenNotToUse: [
    "쓰기가 병목일 때. 복제본은 프라이머리의 쓰기를 모두 받아 재생하므로, 복제본을 늘려도 쓰기 부하는 나눠지지 않습니다. 쓰기까지 나눠야 하면 데이터를 나눠 저장합니다.",
    "모든 읽기가 마지막 커밋을 봐야 할 때. 비동기 복제본은 복제 지연만큼 옛 값을 돌려줍니다. 그런 읽기는 프라이머리로 보내거나, PostgreSQL synchronous_commit = remote_apply처럼 커밋이 synchronous_standby_names에 둔 복제본의 재생을 기다리게 하고 그 복제본에서 읽어야 합니다.",
    "고가용성 대기 서버에 무거운 분석 쿼리까지 맡길 때. PostgreSQL 문서는 고가용성용 대기 서버에는 재생 지연 한도를 낮게(0까지), 분석용에는 길게 두라고 설명합니다. 한 서버에서 두 요구가 부딪히니 용도별로 따로 둡니다.",
  ],
  cases: [
    {
      title: "GitHub: 복제본으로 옮긴 읽기",
      scenario:
        "쓰기 직후에도 안전한 읽기를 복제본으로 보냅니다. 마지막 쓰기 뒤 5초가 지나야 복제본에서 읽던 규칙을, freno가 알려 주는 클러스터의 최대 복제 지연이 마지막 쓰기 뒤 지난 시간보다 작으면 복제본에서 읽는 규칙으로 바꿨습니다. 그 결과 프라이머리로 가던 요청의 약 30%를 복제본으로 옮겼습니다.",
      sourceLabel: "GitHub Blog: Mitigating replication lag and reducing read load with freno",
      sourceUrl:
        "https://blog.github.com/engineering/infrastructure/mitigating-replication-lag-and-reducing-read-load-with-freno/",
    },
    {
      title: "GitLab: 데이터베이스 부하 분산",
      scenario:
        "읽기는 설정한 호스트들에 나누고 쓰기는 늘 프라이머리로 보냅니다. 보조 서버가 max_replication_lag_time(기본 60초)이나 max_replication_difference(기본 8MB)보다 뒤처지면 따라올 때까지 건너뛰고, 쓸 수 있는 보조 서버가 없으면 프라이머리에서 읽습니다.",
      sourceLabel: "GitLab Docs: Database Load Balancing",
      sourceUrl: "https://docs.gitlab.com/administration/postgresql/database_load_balancing/",
    },
    {
      title: "Amazon Aurora: reader endpoint",
      scenario:
        "읽기 연결을 Aurora 복제본들에 나눠 주는 주소를 따로 둡니다. 읽고 쓰는 연결은 cluster endpoint로, 읽기 전용 연결은 reader endpoint로 연결하면 Aurora가 복제본 사이에 연결을 나눕니다.",
      sourceLabel: "Amazon Aurora User Guide: Amazon Aurora endpoint connections",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Overview.Endpoints.html",
    },
    {
      title: "ProxySQL: 지연 한도로 복제본 내리기",
      scenario:
        "프록시가 복제본의 지연을 보고 라우팅에서 뺍니다. mysql_servers의 max_replication_lag(초)를 넘은 복제본은 따라올 때까지 SHUNNED 상태로 빠집니다. weight가 클수록 호스트 그룹 안에서 그 서버가 고를 확률이 높아집니다.",
      sourceLabel: "ProxySQL docs: MySQL Tables, mysql_servers",
      sourceUrl: "https://proxysql.com/documentation/main-runtime/mysql-tables/",
    },
  ],
  alternatives: [
    {
      name: "캐시 어사이드",
      slug: "cache-aside",
      reason:
        "같은 데이터를 반복해 읽을 때 씁니다. 읽기 부하를 복제본 대신 캐시가 받아, 프라이머리로 가는 읽기를 줄입니다.",
    },
    {
      name: "샤딩",
      slug: "sharding",
      reason:
        "쓰기까지 나눠야 할 때 씁니다. 읽기 복제본은 같은 데이터를 복사해 읽기만 나누고, 샤딩은 데이터를 나눠 쓰기도 나눕니다.",
    },
    {
      name: "CQRS",
      slug: "cqrs",
      reason:
        "읽기에 맞는 모델이 따로 필요할 때 씁니다. 복제본은 같은 스키마를 복사하고, CQRS는 읽기 모델 자체를 따로 설계합니다.",
    },
    {
      name: "자기 쓰기 읽기",
      slug: "read-your-writes",
      reason:
        "방금 쓴 사용자에게 그 값을 보여 줘야 할 때 함께 씁니다. 쓴 뒤 잠시 프라이머리에서 읽거나, 쓰기 위치까지 복제본이 따라오길 기다립니다.",
    },
  ],
};
