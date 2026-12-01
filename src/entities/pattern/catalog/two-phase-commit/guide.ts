import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/two-phase-commit.tsv
// PostgreSQL 동작은 research/verify/two-phase-commit/results.txt의 실제 실행 결과입니다 (postgres:17.12).
export const guide: PatternGuide = {
  origin:
    "Jim Gray와 Leslie Lamport는 2004년 논문 「Consensus on Transaction Commit」에서 2단계 커밋을 고전적인 트랜잭션 커밋 프로토콜로 소개하며 Gray의 1978년 강의록 「Notes on Data Base Operating Systems」를 출처로 듭니다. 같은 논문은 코디네이터가 하나뿐이라 그 장애가 프로토콜을 막는다(block)고 지적합니다. 대안으로 코디네이터 2F+1개 중 F+1개만 살아 있으면 진행하는 Paxos Commit을 제안하고, 2단계 커밋을 F = 0인 경우로 보였습니다.",
  whenToUse: [
    "여러 DB의 변경이 함께 커밋되거나 함께 취소돼야 합니다. MySQL 문서는 모든 브랜치가 준비됐다고 답하면 모두 커밋하고, 하나라도 못 한다고 답하면 모두 롤백한다고 설명합니다. 준비된 변경은 커밋 전까지 다른 세션에 보이지 않습니다. 이 항목의 검증에서 PostgreSQL은 PREPARE 뒤에도 COMMIT PREPARED 전까지 이전 잔액을 돌려줍니다.",
    "한 시스템 안에서 샤드나 파티션을 묶습니다. Spanner는 split에 걸친 트랜잭션에, Kafka는 여러 파티션에 쓰는 트랜잭션에 코디네이터 기반 2단계 커밋을 씁니다. Citus는 PostgreSQL의 PREPARE TRANSACTION으로 여러 워커의 변경을 묶습니다. 셋 다 코디네이터와 참여자를 한 시스템이 운영하고, 코디네이터의 상태도 복제하거나 다시 읽을 수 있게 둡니다.",
    "모든 참여자가 XA나 PREPARE TRANSACTION을 지원합니다. MySQL은 InnoDB에서 XA를 지원하고, PostgreSQL은 PREPARE TRANSACTION, COMMIT PREPARED, ROLLBACK PREPARED를 제공합니다. PostgreSQL 문서는 이 명령이 외부 트랜잭션 관리자를 위한 것이라 애플리케이션이 직접 쓰지 말라고 합니다.",
  ],
  whenNotToUse: [
    "독립적으로 배포하는 서비스 사이에는 쓰지 않습니다. microservices.io는 서비스에 걸친 트랜잭션에서 2PC를 선택지에서 빼고 사가를 씁니다. DB나 메시지 브로커가 2PC를 지원하지 않을 수 있고, 서비스를 DB와 브로커 모두에 묶는 것도 바람직하지 않다고 설명합니다.",
    "코디네이터 장애 동안 잠금이 남으면 안 됩니다. Gray와 Lamport는 모든 참여자가 준비됐다고 답한 뒤 코디네이터가 죽으면, 참여자들이 커밋인지 중단인지 알 방법이 없다고 설명합니다. PostgreSQL 문서는 준비된 트랜잭션이 쥔 잠금을 계속 유지하고, 오래 두면 VACUUM을 방해하며 극단적으로는 트랜잭션 ID wraparound를 막으려 DB가 멈출 수 있다고 경고합니다. 이 시뮬레이션에서 코디네이터가 3000ms 멈추면 두 참여자는 3800ms 동안 준비 상태로 잠금을 쥐고, 같은 행을 바꾸려는 쓰기는 3200ms를 기다립니다.",
    "트랜잭션 관리자 없이 켜 두지 않습니다. PostgreSQL 문서는 준비된 트랜잭션을 추적해 바로 끝내 줄 외부 관리자가 없다면 max_prepared_transactions를 0으로 두라고 합니다. 실수로 만들어진 뒤 잊힌 준비된 트랜잭션이 문제를 일으키는 것을 막기 위해서입니다.",
  ],
  tradeoffs: [
    "준비를 마친 참여자는 혼자 결정하지 못합니다. Gray와 Lamport의 정의에서 준비 상태의 참여자는 다른 모든 참여자도 커밋하기로 했을 때만 커밋할 수 있습니다. PostgreSQL에서 PREPARE TRANSACTION 뒤의 트랜잭션은 디스크에 저장되고 세션에서 떨어집니다. 이 항목의 검증에서 준비된 트랜잭션은 세션을 모두 끊어도, 서버를 SIGKILL로 죽였다 살려도 pg_prepared_xacts에 남고 행 잠금도 유지됐습니다.",
    "결정은 2단계 전에 코디네이터 로그에 남깁니다. Gray와 Lamport는 코디네이터가 커밋을 보내기 전에 결정을 안정 저장소에 쓴다고 설명합니다. 코디네이터가 이 기록 뒤에 죽으면 예제는 복구 때 로그의 결정을 다시 보냅니다. 기록 전에 죽었다면 커밋을 보낸 적이 없으므로 예제는 중단으로 처리합니다(presumed abort). Kafka도 트랜잭션 로그에 prepare_commit을 쓴 뒤에는 그 트랜잭션이 반드시 커밋된다고 설명합니다.",
    "in-doubt 트랜잭션을 찾아 끝내는 경로가 있어야 합니다. PostgreSQL은 pg_prepared_xacts에 준비된 트랜잭션을 보여 주고, COMMIT PREPARED와 ROLLBACK PREPARED는 어느 세션에서나 실행할 수 있습니다. MySQL은 XA RECOVER가 PREPARED 상태의 XA 트랜잭션을 보여 주고, 8.4에서는 xa_detach_on_prepare가 기본으로 켜져 다른 연결이 커밋하거나 롤백할 수 있습니다. Citus 블로그는 코디네이터가 영구히 사라지면 워커의 트랜잭션이 끝내 해결되지 않을 수 있다고 경고합니다.",
    "PostgreSQL은 준비 기능이 기본으로 꺼져 있습니다. max_prepared_transactions는 기본 0이고 서버를 재시작해야 바뀝니다. 이 항목의 검증에서 0일 때 PREPARE TRANSACTION은 prepared transactions are disabled 오류를 내고 트랜잭션은 롤백됐습니다. 문서는 쓸 거라면 max_connections 이상으로 두라고 하고, 스탠바이는 프라이머리와 같거나 큰 값이어야 쿼리를 받습니다. gid는 200바이트 미만의 문자열 리터럴이고, 준비 중인 다른 트랜잭션과 겹치면 거절됩니다.",
    "같은 행을 기다리는 쪽은 lock_timeout으로 끊습니다. 준비된 트랜잭션의 잠금에 막힌 문장은 PostgreSQL 기본값(lock_timeout = 0)에서 끝없이 기다립니다. 이 항목의 검증에서 lock_timeout을 1초로 둔 세션은 같은 행 UPDATE가 lock timeout 오류로 끝났고, 다른 행 UPDATE는 막히지 않았습니다. 이 시뮬레이션에서 lock_timeout을 1000ms로 두면 쓰기는 코디네이터가 돌아오기 전에 실패합니다.",
  ],
  cases: [
    {
      title: "Google Spanner: split에 걸친 쓰기",
      scenario:
        "여러 split에 걸친 트랜잭션에만 2단계 커밋을 씁니다. 관련 split이 모두 참여자가 되고, 그중 하나가 코디네이터가 되어 모두 함께 커밋하거나 중단하게 합니다. 참여자는 첫 단계에서 잠금을 잡고 그 결과를 자기 Paxos 로그에 남기며, 코디네이터 split의 복제본 과반이 커밋 결정을 저장하면 트랜잭션이 커밋됩니다.",
      sourceLabel: "Google Cloud docs: Spanner, Life of Spanner reads and writes",
      sourceUrl: "https://docs.cloud.google.com/spanner/docs/whitepapers/life-of-reads-and-writes",
    },
    {
      title: "Apache Kafka 트랜잭션",
      scenario:
        "트랜잭션 코디네이터가 여러 파티션의 쓰기를 2단계로 커밋합니다. 코디네이터는 내부 토픽인 트랜잭션 로그에 prepare_commit을 기록하고, 각 파티션에 커밋 마커를 쓴 뒤 트랜잭션을 완료로 표시합니다. read_committed 컨슈머는 커밋된 트랜잭션의 메시지만 받습니다. 브로커가 죽으면 그 로그 파티션의 새 리더가 코디네이터가 되어 로그에서 상태를 다시 만듭니다.",
      sourceLabel: "Confluent blog: Transactions in Apache Kafka",
      sourceUrl: "https://www.confluent.io/blog/transactions-apache-kafka/",
    },
    {
      title: "Citus: 여러 PostgreSQL 워커에 걸친 트랜잭션",
      scenario:
        "PREPARE TRANSACTION으로 워커들을 묶습니다. 코디네이터 노드가 워커에 PREPARE TRANSACTION을 보내고, 모두 커밋에 찬성하면 COMMIT PREPARED를 보냅니다. 보낸 PREPARE는 메타데이터 테이블에 기록해 두고, 크래시 복구 때와 주기적으로 확인해 끝나지 않은 워커 트랜잭션을 복구합니다.",
      sourceLabel: "Citus Data blog: How Citus Executes Distributed Transactions on Postgres",
      sourceUrl:
        "https://www.citusdata.com/blog/2017/11/22/how-citus-executes-distributed-transactions/",
    },
  ],
  alternatives: [
    {
      name: "사가",
      slug: "saga",
      reason:
        "서비스마다 DB가 있고 중간 상태가 보여도 될 때 씁니다. 단계마다 커밋해 잠금을 바로 풀고, 실패하면 보상 트랜잭션으로 되돌립니다. 격리는 semantic lock 같은 대응책으로 일부만 되살립니다.",
    },
    {
      name: "트랜잭셔널 아웃박스",
      slug: "transactional-outbox",
      reason:
        "DB 변경과 메시지 발행을 묶을 때 씁니다. DB와 브로커를 XA로 묶는 대신 메시지를 같은 DB 트랜잭션에 저장하고 커밋 뒤 비동기로 발행합니다.",
    },
    {
      name: "팍소스",
      reason:
        "코디네이터 장애에도 막히지 않아야 할 때 씁니다. Paxos Commit은 코디네이터를 2F+1개로 복제해 과반이 살아 있으면 진행하고, 장애가 없을 때 메시지 지연이 한 번 늘어납니다.",
    },
  ],
};
