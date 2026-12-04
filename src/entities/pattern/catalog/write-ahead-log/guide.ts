import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/write-ahead-log.tsv
// DB 동작은 research/verify/write-ahead-log/results.tsv의 실제 실행 결과입니다 (postgres:17.12).
// 장애는 docker kill --signal KILL로 모든 서버 프로세스를 한 번에 죽인 것이고, 운영체제는 계속 돌았습니다.
export const guide: PatternGuide = {
  origin:
    "Bernstein, Hadzilacos, Goodman의 1987년 책 「Concurrency Control and Recovery in Database Systems」 6장은 복구 관리자가 지켜야 할 두 규칙을 듭니다. Undo 규칙은 커밋된 값을 커밋되지 않은 값으로 덮기 전에 그 값을 안정 저장소에 남기라는 것이고, 책은 이를 흔히 write ahead log 프로토콜이라 부른다고 적습니다. Redo 규칙은 트랜잭션이 커밋하기 전에 쓴 값이 데이터베이스나 로그에 안정적으로 저장돼 있어야 한다는 것입니다. PostgreSQL 문서는 WAL을 데이터 파일 변경 전에 그 변경을 설명하는 레코드를 영구 저장소에 flush하는 방식으로 설명합니다.",
  whenToUse: [
    "커밋 지연과 내구성 설정을 정할 때. PostgreSQL synchronous_commit과 MySQL innodb_flush_log_at_trx_commit은 커밋이 로그 flush를 기다릴지 정합니다. 기본값(on, 1)은 커밋에 응답하기 전에 로그를 flush합니다. PostgreSQL 17.12에서 서버 프로세스를 kill -9로 죽이고 재시작하자 기본값으로 커밋한 행은 모두 남았습니다. 전원 장애는 시험하지 않았습니다.",
    "장애 뒤 복구 시간과 WAL 양을 조절할 때. 복구는 마지막 체크포인트의 redo 위치부터 WAL을 다시 적용합니다. checkpoint_timeout과 max_wal_size를 줄이면 복구는 빨라지지만 더티 페이지 flush가 잦아집니다. full_page_writes가 켜져 있으면(기본값) 체크포인트 뒤 첫 변경마다 페이지 전체를 WAL에 써 WAL도 늘어납니다.",
    "복제와 변경 데이터 캡처를 이해할 때. PostgreSQL 스트리밍 복제는 WAL을 복제본에 보내 적용하고, 논리 디코딩은 WAL에서 행 변경을 읽습니다. wal_level이 기록할 정보의 양을 정합니다. 기본값 replica는 WAL 보관과 복제에 충분하고, 논리 디코딩에는 logical이 필요합니다.",
  ],
  whenNotToUse: [
    "fsync를 끄는 것으로 커밋을 빠르게 하려 할 때. PostgreSQL 문서는 fsync = off가 전원 장애나 운영체제 장애에서 복구할 수 없는 데이터 손상을 낼 수 있다고 경고합니다. 최근 커밋 일부를 잃어도 되면 synchronous_commit = off를 씁니다. 이 설정은 일관성을 깨지 않습니다.",
    "잃으면 안 되는 커밋에 synchronous_commit = off를 쓸 때. 응답을 받은 커밋도 장애 때 사라질 수 있습니다. PostgreSQL 17.12에서 wal_writer_delay를 10s로 두고 서버 프로세스를 kill -9로 죽인 결과, off로 커밋한 3건이 재시작 뒤 모두 없었습니다. 트랜잭션마다 바꿀 수 있으므로 로그성 쓰기에만 SET LOCAL로 끕니다.",
    "WAL만으로 백업이 된다고 볼 때. 체크포인트가 지나면 앞의 WAL 세그먼트는 재활용됩니다. 특정 시점 복구에는 기본 백업과 WAL 보관이 따로 필요합니다.",
  ],
  cases: [
    {
      title: "PostgreSQL: fsync 오류 처리 변경 (fsyncgate, 2018)",
      scenario:
        "PostgreSQL이 fsync 실패 때 재시도 대신 PANIC하도록 바꿨습니다. Linux에서 fsync 오류는 한 번만 보고되거나 사라질 수 있고, 실패한 버퍼가 깨끗한 것으로 표시돼 다시 호출한 fsync가 잘못 성공할 수 있었습니다. PostgreSQL은 성공한 fsync가 파일의 데이터가 모두 디스크에 있다는 뜻이라고 가정했습니다. PostgreSQL 12의 변경이 11, 10, 9.6, 9.5, 9.4에도 들어갔습니다.",
      sourceLabel: "PostgreSQL Wiki: Fsync Errors",
      sourceUrl: "https://wiki.postgresql.org/wiki/Fsync_Errors",
    },
    {
      title: "Amazon Aurora: redo 처리를 스토리지로 (2017)",
      scenario:
        "데이터베이스가 redo 로그만 스토리지에 보냅니다. Aurora는 redo 처리를 여러 테넌트가 쓰는 전용 스토리지 서비스로 옮겼습니다. 논문은 이 구조가 네트워크 트래픽을 줄이고, 빠른 장애 복구와 데이터 손실 없는 복제본 장애 조치를 가능하게 한다고 적습니다.",
      sourceLabel: "Verbitski et al.: Amazon Aurora (SIGMOD 2017)",
      sourceUrl:
        "https://www.amazon.science/publications/amazon-aurora-design-considerations-for-high-throughput-cloud-native-relational-databases",
    },
    {
      title: "SQLite: WAL 모드 (문서 예시)",
      scenario:
        "변경을 별도 WAL 파일에 덧붙이고 원래 데이터베이스 파일은 그대로 둡니다. 커밋 레코드를 WAL에 덧붙이면 커밋이고, 읽기는 쓰기를 막지 않고 쓰기도 읽기를 막지 않습니다. WAL이 1000페이지에 닿으면 체크포인트가 변경을 데이터베이스 파일로 옮깁니다. PRAGMA journal_mode=WAL로 켭니다.",
      sourceLabel: "SQLite: Write-Ahead Logging",
      sourceUrl: "https://www.sqlite.org/wal.html",
    },
    {
      title: "MySQL InnoDB: innodb_flush_log_at_trx_commit (문서 예시)",
      scenario:
        "redo 로그 flush 시점으로 내구성과 성능을 바꿉니다. 기본값 1은 커밋마다 로그를 쓰고 flush하며 완전한 ACID에 필요합니다. 0과 2는 약 1초마다 flush해, flush되지 않은 트랜잭션을 장애 때 잃을 수 있습니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: InnoDB Startup Options and System Variables",
      sourceUrl:
        "https://dev.mysql.com/doc/refman/8.4/en/innodb-parameters.html#sysvar_innodb_flush_log_at_trx_commit",
    },
  ],
  alternatives: [
    {
      name: "변경 데이터 캡처",
      slug: "change-data-capture",
      reason:
        "WAL을 읽어 행 변경을 다른 시스템으로 보냅니다. PostgreSQL WAL이나 MySQL binlog 같은 커밋 로그를 씁니다.",
    },
    {
      name: "읽기 복제본",
      slug: "read-replica",
      reason:
        "WAL로 복제본을 만듭니다. PostgreSQL 스트리밍 복제는 WAL을 복제본에 보내 적용하고, MySQL 복제는 redo 로그가 아닌 binlog를 씁니다.",
    },
    {
      name: "다중 버전 동시성 제어",
      slug: "mvcc",
      reason:
        "WAL은 장애 뒤 복구를, MVCC는 동시 실행 중 읽기를 다룹니다. PostgreSQL에서는 갱신이 만든 새 행 버전도 WAL에 기록됩니다.",
    },
  ],
};
