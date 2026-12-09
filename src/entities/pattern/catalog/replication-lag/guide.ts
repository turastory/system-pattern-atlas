import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/replication-lag.tsv
// 실행 기록: research/verify/replication-lag (PostgreSQL 17.12, MySQL 8.4.13, evidence/verify/replication-lag)
export const guide: PatternGuide = {
  whenToUse: [
    "비동기 복제본에서 읽을 때. PostgreSQL 스트리밍 복제는 기본이 비동기이고, 커밋과 대기 서버에서 보이는 시점 사이에 짧은 지연이 있습니다. 문서는 대기 서버가 부하를 따라갈 수 있으면 이 지연이 보통 1초 미만이라고 설명합니다. 이 항목의 실행에서 초당 약 40번 커밋하는 동안 replay_lag 중앙값은 1.0ms였습니다(PostgreSQL 17.12).",
    "복제본에서 오래 걸리는 쿼리를 돌릴 때. PostgreSQL 대기 서버는 쿼리가 아직 볼 수 있는 행을 지우는 VACUUM 기록의 재생을 미루고, max_standby_streaming_delay(기본 30초)를 넘기면 그 쿼리를 취소합니다. 이 항목의 실행에서 한도를 5초로 둔 대기 서버의 replay_lag는 5.1초까지 올랐다가 쿼리가 취소된 뒤 몇 ms로 돌아왔습니다.",
    "큰 배치나 대량 변경을 돌릴 때. MySQL은 트랜잭션 전체를 커밋할 때 바이너리 로그에 써서, 복제본은 소스가 커밋한 뒤에야 적용을 시작합니다. 이 항목의 실행에서 300만 행 UPDATE 뒤 Seconds_Behind_Source가 10까지 올랐습니다(MySQL 8.4.13). GitHub은 대량 변경을 작은 조각으로 나누고 복제 지연을 보며 조각 사이에 쉽니다.",
    "장애 조치로 복제본을 승격할 때. PostgreSQL 문서는 비동기 복제에서 프라이머리가 죽으면 커밋된 트랜잭션 일부가 대기 서버에 없을 수 있고, 잃는 양은 장애 조치 시점의 복제 지연에 비례한다고 설명합니다.",
  ],
  whenNotToUse: [
    "모든 읽기와 쓰기가 프라이머리로 갈 때. 복제본에서 읽지 않으면 사용자가 옛 값을 볼 일이 없습니다. 장애 조치에서 잃을 수 있는 양은 그대로 남습니다.",
    "커밋이 대기 서버의 재생을 기다리게 했을 때. PostgreSQL synchronous_commit = remote_apply이면 synchronous_standby_names의 대기 서버가 재생한 뒤에 커밋이 돌아옵니다. 문서는 replay_lag로 remote_apply가 커밋에 더한 지연을 가늠할 수 있다고 설명합니다. 지연이 읽기에서 커밋으로 옮겨 갑니다.",
    "지연을 일부러 둔 복제본일 때. PostgreSQL recovery_min_apply_delay는 대기 서버가 각 커밋을 정한 시간 뒤에 재생하게 해, 실수로 지운 데이터를 되살릴 기회를 줍니다. 이 지연은 줄일 대상이 아닙니다.",
  ],
  cases: [
    {
      title: "GitHub: freno로 대량 쓰기 조절",
      scenario:
        "복제 지연을 보며 대량 변경의 속도를 조절합니다. pt-heartbeat가 프라이머리에 100ms마다 타임스탬프를 쓰고, 복제본에서 현재 시각과의 차이로 지연을 잽니다. 대량 변경은 작은 조각으로 나눠, 서비스 중인 복제본의 지연이 기대치(1초 미만)를 넘으면 다음 조각을 멈춥니다. 지연이 큰 복제본은 몇 초 뒤 서비스 풀에서 뺍니다.",
      sourceLabel: "GitHub Blog: Mitigating replication lag and reducing read load with freno",
      sourceUrl:
        "https://blog.github.com/engineering/infrastructure/mitigating-replication-lag-and-reducing-read-load-with-freno/",
    },
    {
      title: "Amazon RDS: ReplicaLag 지표",
      scenario:
        "같은 지표 이름을 엔진마다 다른 식으로 계산합니다. MySQL과 MariaDB는 SHOW REPLICA STATUS의 Seconds_Behind_Master 값을, PostgreSQL은 now()와 pg_last_xact_replay_timestamp()의 차이를 ReplicaLag로 보고합니다. MySQL에서 -1은 복제가 동작하지 않는다는 뜻입니다.",
      sourceLabel: "Amazon RDS User Guide: Monitoring read replication",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.Monitoring.html",
    },
    {
      title: "PostgreSQL: 대기 서버 용도별 지연 한도",
      scenario:
        "대기 서버의 용도에 따라 max_standby_streaming_delay를 다르게 둡니다. 문서는 고가용성용 대기 서버에는 낮은 값(0까지)을, 분석 쿼리용 대기 서버에는 몇 시간이나 -1(쿼리를 끝까지 기다림)을 쓸 수 있다고 설명합니다.",
      sourceLabel: "PostgreSQL 17 docs: Hot Standby, Handling Query Conflicts",
      sourceUrl: "https://www.postgresql.org/docs/17/hot-standby.html",
    },
    {
      title: "MySQL 8.4: 병렬 적용 기본값",
      scenario:
        "복제본이 기본으로 여러 스레드에서 트랜잭션을 적용합니다. replica_parallel_workers 기본값은 4이고, replica_preserve_commit_order도 기본으로 켜져 복제본에서 커밋이 릴레이 로그 순서대로 보입니다. 1로 두면 워커 하나가 차례로 적용합니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: Replica Server Options and Variables",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/replication-options-replica.html",
    },
  ],
  alternatives: [
    {
      name: "자기 쓰기 읽기",
      slug: "read-your-writes",
      reason:
        "지연을 없애지 않고 쓴 사용자에게만 숨길 때 씁니다. 쓴 뒤 잠시 프라이머리에서 읽거나, 쓰기의 WAL 위치까지 복제본이 따라올 때까지 기다립니다.",
    },
    {
      name: "단조 읽기",
      slug: "monotonic-reads",
      reason:
        "지연이 다른 복제본을 오가며 값이 뒤로 가는 것을 막을 때 씁니다. 사용자를 한 복제본에 고정하거나, 이미 읽은 위치까지 따라온 복제본에서만 읽습니다.",
    },
    {
      name: "선형화 가능성",
      slug: "linearizability",
      reason:
        "누가 읽든 완료된 쓰기를 봐야 할 때 씁니다. PostgreSQL remote_apply는 커밋이 대기 서버의 재생까지 기다려, 읽기의 지연을 커밋의 지연으로 바꿉니다.",
    },
    {
      name: "반동기 복제",
      slug: "semi-sync-replication",
      reason:
        "장애 조치에서 잃는 커밋을 줄일 때 씁니다. MySQL 반동기 복제에서 프라이머리는 변경이 복제본 하나 이상에 전달된 뒤에 커밋을 확인합니다. 복제본은 받은 변경을 아직 적용하지 않았을 수 있어 읽기의 지연은 남습니다.",
    },
  ],
};
