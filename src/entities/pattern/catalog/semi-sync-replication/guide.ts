import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/semi-sync-replication.tsv
// MySQL과 PostgreSQL 동작은 research/verify/semi-sync-replication의 실제 실행 결과입니다
// (mysql:8.4.13, postgres:17.12).
export const guide: PatternGuide = {
  whenToUse: [
    "source가 죽어도 응답한 커밋을 잃으면 안 될 때. MySQL 문서는 비동기 복제에서 source가 죽으면 커밋한 트랜잭션이 어느 복제본에도 전달되지 않았을 수 있다고 설명합니다. 반동기 복제는 source가 죽어도 커밋한 트랜잭션이 복제본 하나 이상에 전달됐음을 보장합니다. mysql:8.4.13으로 기록한 실행에서 비동기 source가 응답한 커밋 5개는 두 복제본 어디에도 없었습니다.",
    "복제본이 가깝고 네트워크가 빠를 때. MySQL 문서는 느려지는 정도가 적어도 복제본까지의 TCP/IP 왕복 시간이라, 가까운 서버끼리 빠른 네트워크에서 가장 잘 맞는다고 설명합니다. GitHub은 같은 데이터센터의 복제본에 반동기 복제를 켭니다.",
    "쓰기가 잠깐 멈추는 편이 유실보다 나을 때. 복제본이 답하지 않으면 커밋은 rpl_semi_sync_source_timeout까지 기다립니다. GitHub은 이 값을 500ms로 두고, 확인이 실패할 때 짧게 막히는 것을 받아들입니다.",
  ],
  whenNotToUse: [
    "커밋 직후 복제본에서 읽은 값이 최신이어야 할 때. 반동기 복제는 복제본이 받았음만 기다리고 적용은 기다리지 않습니다. 기록한 실행에서 반동기 커밋이 돌아온 직후 복제본을 읽자 5,000행 UPDATE 50번이 모두 아직 반영되지 않았습니다. PostgreSQL은 synchronous_commit = remote_apply로 적용까지 기다릴 수 있습니다.",
    "시간 초과 뒤에도 유실이 없어야 할 때. MySQL source는 시간 초과 뒤 비동기 복제로 내려가고, 그동안 응답한 커밋은 복제본에 없을 수 있습니다. 기록한 실행에서 비동기로 내려간 뒤 응답한 커밋 5개가 승격할 복제본에 없었습니다. PostgreSQL 동기 복제는 시간 초과 없이 기다리고, Meta는 유실 없음 보장을 위해 반동기 구성에서 Raft로 옮겼습니다.",
    "데이터센터 전체 장애에도 무손실이어야 할 때. 확인을 기다릴 복제본이 멀수록 모든 커밋이 그 왕복 시간만큼 늦어집니다. GitHub은 데이터센터 전체 장애 때의 무손실 장애 조치는 비용이 커서 기대하지 않는다고 적었습니다.",
  ],
  cases: [
    {
      title: "GitHub: 같은 데이터센터 복제본의 반동기 복제",
      scenario:
        "같은 데이터센터 복제본에 반동기 복제를 켜고 시간 초과를 500ms로 둡니다. primary는 변경이 복제본 하나 이상에 전달됐다고 알기 전에는 커밋을 확인하지 않습니다. GitHub은 이 값에서 비동기로 내려가는 일을 관찰하지 못했다고 적었습니다. primary가 죽으면 무손실 장애 조치를 기대하지만 강제하지는 않습니다.",
      sourceLabel: "GitHub Blog: MySQL High Availability at GitHub (2018)",
      sourceUrl:
        "https://blog.github.com/engineering/infrastructure/mysql-high-availability-at-github/",
    },
    {
      title: "Meta: 반동기 복제에서 MySQL Raft로",
      scenario:
        "로그만 받는 복제본 둘이 반동기 확인을 보냈습니다. Meta는 primary가 이 logtailer 둘에 반동기 복제를 하고, 확인은 트랜잭션이 로컬에 기록됐다는 뜻이라고 설명합니다. 커밋은 1ms 미만이었지만 승격과 장애 조치를 자동화로 안전하게 하기 어려웠습니다. Meta는 유실 없음 보장을 서버 안에 두려고 Raft 기반 복제로 옮겼습니다.",
      sourceLabel: "Engineering at Meta: Building and deploying MySQL Raft at Meta (2023)",
      sourceUrl: "https://engineering.fb.com/2023/05/16/data-infrastructure/mysql-raft-meta/",
    },
    {
      title: "Amazon RDS: Multi-AZ DB 클러스터",
      scenario:
        "reader 둘 중 하나 이상의 확인을 받아야 커밋됩니다. RDS for MySQL과 PostgreSQL의 Multi-AZ DB 클러스터는 writer 하나와 reader 둘을 서로 다른 가용 영역에 두고 반동기 복제를 씁니다. 모든 복제본에서 실행과 커밋이 끝났다는 확인은 요구하지 않습니다. 장애 조치 때는 가장 최근 변경 기록을 가진 reader를 고르고, 승격 전에 복제 지연을 먼저 해소합니다.",
      sourceLabel: "Amazon RDS User Guide: Multi-AZ DB cluster deployments",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/multi-az-db-clusters-concepts.html",
    },
  ],
  alternatives: [
    {
      name: "복제 지연",
      slug: "replication-lag",
      reason:
        "반동기 복제는 복제본이 받았음만 기다리고 적용은 기다리지 않아 복제 지연을 없애지 못합니다. 커밋 응답 뒤에도 복제본 읽기는 옛 값일 수 있으니 지연을 따로 재야 합니다.",
    },
    {
      name: "액티브-패시브",
      slug: "active-passive",
      reason:
        "standby를 승격하는 구성에서 반동기 복제를 함께 씁니다. 커밋된 트랜잭션이 복제본에 있음을 보장해 승격 때 데이터 유실을 줄입니다.",
    },
    {
      name: "PACELC",
      slug: "pacelc",
      reason:
        "네트워크 분할이 없을 때도 지연과 일관성 중 하나를 고른다는 정리입니다. 반동기 복제는 커밋 지연을 조금 내고 일관성 쪽으로 옮기는 선택의 예입니다.",
    },
  ],
};
