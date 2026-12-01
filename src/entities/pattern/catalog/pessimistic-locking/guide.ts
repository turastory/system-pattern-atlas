import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/pessimistic-locking.tsv
// DB 동작은 research/verify/pessimistic-locking/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
// 실행 결과의 대기 시간은 T1이 잠금을 1.5초 쥐도록 짠 일정에서 나온 값입니다.
export const guide: PatternGuide = {
  origin:
    "Jakarta Persistence 명세는 바로 잡아 트랜잭션이 끝날 때까지 쥐는 DB 잠금을 pessimistic 잠금이라고 부릅니다. 낙관적 트랜잭션이 늦게 실패하는 문제를 피하려고 미리 잠근다는 뜻입니다. SQL에서는 SELECT ... FOR UPDATE와 FOR SHARE가 이 잠금을 겁니다.",
  whenToUse: [
    "읽은 값으로 판단하고 같은 트랜잭션에서 고칩니다. 잔액을 확인하고 이체하거나, 좌석이 비었는지 보고 예약하는 경우입니다. 실행 결과 PostgreSQL 17과 MySQL 8.4 InnoDB 모두 T2의 SELECT ... FOR UPDATE가 T1의 커밋까지 약 1.9초 기다린 뒤, T1이 쓴 잔액 70을 읽었습니다. 최종 잔액은 두 차감이 모두 반영된 40이었습니다.",
    "같은 행을 여러 요청이 자주 함께 고칩니다. 충돌이 잦으면 낙관적 잠금은 실패와 재시도가 늘어납니다. Jakarta Persistence 명세도 낙관적 잠금은 보통 중간 정도의 경합에 맞고, 늦게 실패하는 문제 때문에 미리 잠그는 편이 나은 경우가 있다고 씁니다.",
    "여러 작업자가 한 테이블에서 일감을 나눠 가집니다. FOR UPDATE SKIP LOCKED는 다른 트랜잭션이 잠근 행을 건너뜁니다. PostgreSQL과 MySQL 문서 모두 큐 같은 테이블의 경합을 피하는 용도로 듭니다. 실행 결과 두 DB 모두 T2가 기다리지 않고 다음 일감인 2번을 받았습니다.",
  ],
  whenNotToUse: [
    "읽기와 쓰기가 다른 요청에 있습니다. 화면에 값을 띄우고 사용자가 고쳐 저장하는 경우, 그동안 잠금을 쥐면 다른 요청이 모두 기다립니다. PostgreSQL 문서도 사용자 입력을 기다리는 동안 트랜잭션을 오래 열어 두지 말라고 합니다. 이때는 버전을 비교하는 낙관적 잠금을 씁니다.",
    "새 값을 SQL 한 문장으로 쓸 수 있습니다. UPDATE accounts SET balance = balance - 30 WHERE id = 1 AND balance >= 30처럼 조건까지 문장에 넣으면 따로 읽지 않아도 됩니다. 바뀐 행 수로 성공을 판단합니다.",
    "판단의 근거가 될 행이 아직 없습니다. 겹치는 예약이 없을 때만 넣는 경우입니다. PostgreSQL의 FOR UPDATE는 조회가 돌려준 행만 잠그므로 잠글 대상이 없습니다. UNIQUE나 EXCLUDE 제약, 또는 SERIALIZABLE을 씁니다.",
  ],
  tradeoffs: [
    "기다리는 시간에 상한을 둡니다. 기본값은 PostgreSQL lock_timeout이 0(제한 없음), InnoDB innodb_lock_wait_timeout이 50초입니다. 실행 결과 1초로 두자 PostgreSQL은 SQLSTATE 55P03 canceling statement due to lock timeout, InnoDB는 ERROR 1205 Lock wait timeout exceeded로 1초 만에 실패했습니다. PostgreSQL 문서는 lock_timeout을 postgresql.conf에 두지 말라고 하므로, 역할이나 트랜잭션(SET LOCAL) 단위로 정합니다.",
    "잠금 실패 뒤 남는 상태가 DB마다 다릅니다. 실행 결과 PostgreSQL은 트랜잭션 전체가 실패 상태가 되어 다음 문장이 25P02로 거부됐습니다. InnoDB는 기다린 문장만 되돌리고 트랜잭션을 열어 두어, 다음 SELECT가 정상 실행됐습니다. InnoDB도 교착 상태(1213)에서는 트랜잭션 전체를 되돌리고, innodb_rollback_on_timeout을 켜면 타임아웃에서도 전체를 되돌립니다. Jakarta Persistence는 이 차이를 PessimisticLockException(트랜잭션 롤백)과 LockTimeoutException(문장만 롤백)으로 나눕니다.",
    'NOWAIT와 SKIP LOCKED는 기다리지 않습니다. 실행 결과 NOWAIT는 PostgreSQL에서 55P03 could not obtain lock on row in relation "accounts", MySQL 8.4.13에서 ERROR 3572로 바로 실패했습니다. SKIP LOCKED는 잠긴 행을 빼고 돌려주므로 데이터가 일관되지 않게 보입니다. 두 DB 문서 모두 일반 트랜잭션 작업에는 맞지 않고 큐 같은 테이블에만 쓰라고 합니다.',
    "InnoDB는 조회가 훑은 인덱스 레코드를 잠급니다. WHERE 조건에 맞지 않는 행도 훑었다면 잠기고, 맞는 인덱스가 없으면 테이블의 모든 행이 잠깁니다. 실행 결과 인덱스 없는 owner 컬럼으로 alice 행을 FOR UPDATE하자, REPEATABLE READ에서 bob 행의 FOR UPDATE NOWAIT가 3572로 실패했습니다. owner에 인덱스를 두거나 READ COMMITTED에서는 실패하지 않았고, PostgreSQL은 두 경우 모두 성공했습니다. 범위 조건에서는 행 사이 빈 구간까지 잠그는 갭 락이 걸립니다.",
    "InnoDB 기본 격리 수준에서는 큐 작업자끼리도 막힐 수 있습니다. MySQL 8.4.13 REPEATABLE READ의 실행 결과, SKIP LOCKED로 서로 다른 일감을 받은 뒤에도 T2의 UPDATE jobs SET status = 'done'이 T1의 커밋까지 기다렸습니다. SKIP LOCKED 없이 FOR UPDATE로 기다리던 T2는 T1이 status를 고치자 ERROR 1213 교착 상태로 되돌려졌습니다. READ COMMITTED에서는 SKIP LOCKED 뒤의 UPDATE가 기다리지 않았고, FOR UPDATE로 기다린 T2는 교착 없이 2번 일감을 받았습니다. PostgreSQL READ COMMITTED도 같았습니다.",
    "잠금은 커밋까지 유지되므로 트랜잭션을 짧게 둡니다. 잠근 채 외부 API를 부르면 그 응답 시간만큼 다른 요청이 기다립니다. 여러 행을 잠글 때는 모든 코드가 같은 순서(예: id 순)로 잠가 교착 상태를 피합니다. PostgreSQL REPEATABLE READ에서는 기다린 끝에 40001 could not serialize access due to concurrent update가 나므로(실행 결과), FOR UPDATE로 기다리는 흐름은 READ COMMITTED에서 돌리거나 재시도를 둡니다.",
  ],
  cases: [
    {
      title: "Solid Queue: FOR UPDATE SKIP LOCKED로 일감 가져오기",
      scenario:
        "Rails 작업 큐가 SKIP LOCKED로 폴링 중 잠금 대기를 피합니다. 작업자는 solid_queue_ready_executions 테이블에서 일감을 가져오고, 가능하면 FOR UPDATE SKIP LOCKED를 써서 폴링할 때 잠금을 기다리지 않습니다. SKIP LOCKED가 없는 오래된 DB에서도 동작하지만, 같은 큐에 작업자를 여럿 두면 잠금 대기가 생길 수 있다고 README가 밝힙니다.",
      sourceLabel: "GitHub: rails/solid_queue README",
      sourceUrl: "https://github.com/rails/solid_queue",
    },
    {
      title: "Hibernate: PESSIMISTIC_WRITE와 잠금 대기 힌트 (문서 예시)",
      scenario:
        "JPA 잠금 모드가 SQL 잠금 구문으로 바뀝니다. PESSIMISTIC_WRITE는 SELECT ... FOR UPDATE로 잠그고, jakarta.persistence.lock.timeout을 0으로 주면 바로 실패(UPGRADE_NOWAIT), -2로 주면 잠긴 행을 건너뜁니다(UPGRADE_SKIPLOCKED). Spring Data JPA에서는 저장소 메서드에 @Lock을 붙여 잠금 모드를 정합니다.",
      sourceLabel: "Hibernate ORM 6.6 User Guide: Locking",
      sourceUrl:
        "https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#locking-pessimistic",
    },
    {
      title: "Django: select_for_update (문서 예시)",
      scenario:
        "ORM이 트랜잭션 밖의 잠금 조회를 오류로 막습니다. select_for_update()는 SELECT ... FOR UPDATE를 만들고, nowait=True면 잠긴 행에서 DatabaseError를, skip_locked=True면 잠긴 행을 건너뜁니다. autocommit 상태에서 평가하면 행이 잠기지 않으므로 TransactionManagementError를 냅니다.",
      sourceLabel: "Django docs: QuerySet API, select_for_update()",
      sourceUrl: "https://docs.djangoproject.com/en/5.2/ref/models/querysets/#select-for-update",
    },
    {
      title: "Ruby on Rails: lock과 with_lock (문서 예시)",
      scenario:
        "ORM이 레코드를 잠그며 다시 읽습니다. lock은 기본으로 FOR UPDATE를 붙이고 'FOR UPDATE NOWAIT' 같은 DB별 구문도 받습니다. with_lock은 트랜잭션을 열고 레코드를 잠금과 함께 다시 읽은 뒤 블록을 실행합니다.",
      sourceLabel: "Rails API: ActiveRecord::Locking::Pessimistic",
      sourceUrl: "https://api.rubyonrails.org/classes/ActiveRecord/Locking/Pessimistic.html",
    },
  ],
  alternatives: [
    {
      name: "낙관적 잠금",
      slug: "optimistic-locking",
      reason:
        "충돌이 드물거나 읽기와 쓰기가 다른 요청에 있을 때. 잠그지 않고 쓸 때 버전을 비교해 충돌한 쪽을 실패시킵니다.",
    },
    {
      name: "갱신 손실",
      slug: "lost-update",
      reason:
        "비관적 잠금이 막는 대표 문제입니다. FOR UPDATE로 읽으면 두 번째 트랜잭션이 기다렸다가 새 값을 읽습니다.",
    },
    {
      name: "쓰기 스큐",
      slug: "write-skew",
      reason:
        "근거 행이 있으면 FOR UPDATE로 막습니다. 근거 행이 아직 없으면 PostgreSQL과 InnoDB READ COMMITTED에서는 잠글 대상이 없습니다.",
    },
    {
      name: "갭 락",
      slug: "gap-lock",
      reason:
        "InnoDB REPEATABLE READ의 범위 FOR UPDATE는 행 사이 빈 구간까지 잠급니다. 아직 없는 행의 삽입도 막지만 대기와 교착이 늘어납니다.",
    },
    {
      name: "교착 상태",
      slug: "deadlock",
      reason:
        "여러 행을 트랜잭션마다 다른 순서로 잠그면 생깁니다. 두 DB 모두 감지해 한쪽을 되돌리므로 재시도가 필요합니다.",
    },
  ],
};
