import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/read-your-writes.tsv
// 실행 기록: research/verify/read-your-writes (PostgreSQL 17.12, evidence/verify/read-your-writes)
export const guide: PatternGuide = {
  origin:
    "Douglas Terry와 동료들이 1994년 Xerox PARC의 Bayou 프로젝트에서 쓴 「Session Guarantees for Weakly Consistent Replicated Data」에서 이름이 나왔습니다. 아무 서버에서나 읽고 쓰는 약한 일관성 저장소 위에 네 가지 세션 보장(Read Your Writes, Monotonic Reads, Writes Follow Reads, Monotonic Writes)을 얹자는 논문입니다. 세션 관리자가 세션의 쓰기 집합을 들고 다니며, 읽기 전에 그 쓰기를 모두 가진 서버를 고릅니다. Werner Vogels는 「Eventually Consistent」에서 이를 최종 일관성의 변형으로 소개하고, 세션이 살아 있는 동안 이를 보장하는 세션 일관성을 그 실용적인 형태로 설명했습니다.",
  whenToUse: [
    "사용자가 방금 바꾼 값을 바로 다시 볼 때. 프로필 저장, 댓글 작성 뒤의 화면이 그 예입니다. Terry와 동료들은 비밀번호를 바꾼 Grapevine 사용자가 가끔 새 비밀번호를 거절당한 사례를 듭니다. Vogels는 자기 쓰기 읽기와 단조 읽기를 실무에서 가장 바라는 두 성질로 꼽습니다.",
    "읽기를 비동기 복제본으로 나눌 때. PostgreSQL 스트리밍 복제는 기본이 비동기이고, 커밋과 복제본에서 보이는 시점 사이에 짧은 지연이 있습니다. 이 항목의 실행에서 지연을 넣지 않은 복제본도 5000행 트랜잭션 직후 읽기 100번 중 99번이 옛 값을 돌려줬습니다(PostgreSQL 17.12).",
    "쓰기와 읽기가 다른 인스턴스로 갈 때. Aurora MySQL의 쓰기 전달(write forwarding)은 읽기 전용 인스턴스가 받은 쓰기를 라이터로 보냅니다. aurora_replica_read_consistency를 SESSION으로 두면 그 세션의 쓰기 결과를 보도록 쿼리가 복제를 기다립니다.",
  ],
  whenNotToUse: [
    "다른 사용자도 그 쓰기를 바로 봐야 할 때. 자기 쓰기 읽기는 다른 프로세스의 연산에는 적용하지 않습니다. 모든 읽기가 완료된 쓰기를 봐야 하면 선형화 가능성이 필요합니다. PostgreSQL에서는 synchronous_commit = remote_apply가 동기 대기 서버의 재생까지 커밋을 기다리게 합니다.",
    "보장이 세션 밖으로 이어져야 할 때. Vogels는 세션이 끝나면 새 세션을 만들어야 하고, 보장이 세션 사이로 이어지지 않는다고 설명합니다. Cosmos DB 문서도 세션 토큰이 없는 클라이언트의 읽기는 최종 일관성처럼 동작한다고 설명합니다. 다른 기기에서 같은 값을 봐야 하면 토큰을 사용자 단위로 저장하거나 프라이머리에서 읽습니다.",
    "읽기가 기다릴 수 없을 때. 토큰 방식은 복제본이 따라올 때까지 읽기를 멈춥니다. 이 항목의 실행에서 1.5초 늦게 재생하는 복제본을 기다린 읽기는 1533ms를 기다렸습니다. 한도를 두고 넘으면 프라이머리에서 읽게 해야 합니다.",
  ],
  cases: [
    {
      title: "Rails: 자동 역할 전환",
      scenario:
        "쓰기 직후의 요청을 정한 시간 동안 라이터로 보냅니다. database_selector에 delay를 주면 POST, PUT, DELETE, PATCH는 라이터로, 최근에 쓴 요청의 GET, HEAD도 delay 안이면 라이터로 갑니다. 기본 delay는 2초이고, Rails 가이드는 이 전환이 의도적으로 단순하다고 밝힙니다.",
      sourceLabel: "Rails Guides: Multiple Databases with Active Record",
      sourceUrl: "https://guides.rubyonrails.org/active_record_multiple_databases.html",
    },
    {
      title: "GitLab: 데이터베이스 부하 분산",
      scenario:
        "쓰기 뒤 그 사용자의 읽기를 최대 30초 동안 프라이머리로 보냅니다. 복제본이 따라오면 더 일찍 되돌립니다. 코드는 프라이머리의 pg_current_wal_insert_lsn()을 기록하고 복제본의 pg_last_wal_replay_lsn()과 비교해 따라온 호스트를 고릅니다. 쓸 수 있는 복제본이 없으면 프라이머리에서 읽습니다.",
      sourceLabel: "GitLab Docs: Database Load Balancing",
      sourceUrl: "https://docs.gitlab.com/administration/postgresql/database_load_balancing/",
    },
    {
      title: "Azure Cosmos DB: 세션 일관성",
      scenario:
        "쓰기마다 받은 세션 토큰으로 읽기를 막아 둡니다. 클라이언트가 읽기에 토큰을 보내고, 복제본이 그 토큰만큼의 데이터가 없으면 같은 리전의 다른 복제본, 필요하면 다른 리전에 다시 묻습니다. 토큰은 파티션 단위이고, 토큰이 없는 클라이언트의 읽기는 최종 일관성처럼 동작합니다.",
      sourceLabel: "Azure Cosmos DB docs: Consistency level choices",
      sourceUrl: "https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels",
    },
    {
      title: "Amazon Aurora MySQL: 쓰기 전달의 읽기 일관성",
      scenario:
        "읽기 전용 인스턴스에서 전달한 쓰기를 같은 세션이 보게 합니다. aurora_replica_read_consistency가 EVENTUAL이면 쿼리가 기다리지 않아 옛 값을 볼 수 있고, SESSION이면 그 세션의 쓰기가 복제될 때까지 기다리며, GLOBAL이면 쿼리 시작 시점까지의 모든 커밋을 기다립니다. 값을 정하지 않으면 쓰기를 전달하지 않습니다.",
      sourceLabel: "Amazon Aurora User Guide: Read consistency for write forwarding",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-mysql-write-forwarding-consistency.html",
    },
    {
      title: "MySQL: WAIT_FOR_EXECUTED_GTID_SET",
      scenario:
        "복제본이 특정 트랜잭션을 적용할 때까지 기다리는 함수입니다. 쓰기의 GTID를 넘기면 서버가 그 GTID 집합을 모두 적용할 때까지 기다리고, 성공하면 0, 시간 초과면 1을 돌려줍니다. PostgreSQL의 LSN 비교와 같은 역할을 GTID로 합니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: Functions Used with Global Transaction Identifiers",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/gtid-functions.html",
    },
  ],
  alternatives: [
    {
      name: "최종 일관성",
      slug: "eventual-consistency",
      reason:
        "쓴 사람도 잠시 옛 값을 봐도 될 때 씁니다. 새 쓰기가 멈추면 결국 같아진다는 것만 보장하므로 라우팅이나 대기가 없습니다.",
    },
    {
      name: "단조 읽기",
      slug: "monotonic-reads",
      reason:
        "내 쓰기가 아니라 이미 본 값이 기준일 때 함께 씁니다. 여러 복제본을 오가며 읽어도 한 번 본 값보다 오래된 값으로 돌아가지 않게 합니다.",
    },
    {
      name: "인과적 일관성",
      slug: "causal-consistency",
      reason:
        "다른 사용자도 원인이 된 쓰기를 결과보다 먼저 봐야 할 때 씁니다. MongoDB의 인과적 일관성 세션은 majority 읽기와 쓰기에서 자기 쓰기 읽기, 단조 읽기, 단조 쓰기, Writes Follow Reads를 함께 보장합니다.",
    },
    {
      name: "선형화 가능성",
      slug: "linearizability",
      reason:
        "누가 읽든 완료된 쓰기를 봐야 할 때 씁니다. PostgreSQL에서는 synchronous_commit = remote_apply로 복제본 재생까지 커밋을 기다려, 모든 쓰기의 지연이 늘어납니다.",
    },
  ],
};
