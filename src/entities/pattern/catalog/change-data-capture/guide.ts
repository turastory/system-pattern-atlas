import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/change-data-capture.tsv
export const guide: PatternGuide = {
  whenToUse: [
    "DB 변경을 검색 인덱스, 캐시, 데이터 레이크로 옮겨야 합니다. 애플리케이션은 DB에만 쓰고, 커넥터가 커밋 로그를 읽어 Kafka로 보냅니다. 이중 쓰기(dual-write)처럼 두 저장소가 어긋날 일이 없습니다.",
    "삭제와 중간 상태까지 놓치면 안 됩니다. Shopify는 updated_at으로 한 시간마다 조회하던 이전 방식이 하드 삭제를 모두 놓치고, updated_at을 바꾸지 않은 변경과 실행 사이의 중간 상태도 잃는다고 했습니다. 커밋 로그에는 행 변경이 모두 남습니다.",
    "쓰기 경로의 코드를 고치기 어렵습니다. 로그를 읽으므로 애플리케이션에 발행 코드를 더하지 않습니다. Airbnb는 로그 읽기가 트리거나 폴링과 달리 비동기이고 쓰기 경로에 끼어들지 않으며, 커밋 시점 순서와 트랜잭션 경계를 보존한다고 봤습니다.",
  ],
  whenNotToUse: [
    "다른 서비스와 주고받을 이벤트 계약이 필요합니다. CDC 이벤트는 테이블 구조를 그대로 담아 컬럼 변경이 컨슈머에 바로 닿습니다. Shopify는 정수 컬럼을 문자열로 바꾸는 것처럼 호환되지 않는 변경에는 컨슈머가 함께 바뀌어야 한다고 했습니다. 계약을 따로 두려면 트랜잭셔널 아웃박스(transactional-outbox)를 CDC로 읽습니다.",
    "쓴 직후 다른 시스템에서 바로 읽어야 합니다. 변경은 커밋 뒤 비동기로 전달됩니다. Shopify에서 MySQL에 넣은 행이 Kafka에 나타나기까지 p99 지연은 10초 미만이었습니다.",
    "DB의 로그 설정이나 권한을 바꿀 수 없습니다. Debezium MySQL 커넥터는 binlog_format=ROW, binlog_row_image=FULL과 클러스터에서 고유한 server-id가 필요합니다. PostgreSQL 커넥터는 wal_level=logical과 복제 슬롯이 필요하고, Amazon RDS에서는 파라미터 그룹을 바꾼 뒤 인스턴스를 재시작해야 할 수 있습니다.",
  ],
  tradeoffs: [
    "전달은 최소 한 번입니다. Debezium은 정상 운영에서는 변경을 정확히 한 번 전달하지만, 장애에서 복구하는 동안 일부를 반복합니다. Kafka Connect 프로세스가 죽으면 커넥터는 마지막으로 기록된 오프셋부터 다시 읽습니다. 오프셋은 Kafka Connect 워커 설정 offset.flush.interval.ms(기본 60000ms)마다 기록됩니다. 이벤트의 binlog 파일, 위치, GTID로 중복을 가립니다. 이 시뮬레이션에서 3초에 위치 1100을 기록하고 3.5초에 죽으면, 재시작 뒤 위치 1200의 삭제와 tombstone이 한 번 더 나갑니다.",
    "순서는 행 단위로만 지켜집니다. Debezium은 기본으로 기본 키를 메시지 키로 쓰고, Kafka는 같은 키의 이벤트를 같은 파티션에 넣어 쓴 순서대로 읽게 합니다. 테이블마다 토픽이 따로라서 다른 테이블의 변경 사이 순서는 컨슈머가 맞춰야 합니다. 예제의 복제본은 행마다 마지막으로 반영한 binlog 위치를 기억해 그보다 앞선 이벤트를 건너뜁니다. binlog 파일과 위치는 MySQL 서버마다 따로 매겨지므로, 장애 조치로 읽는 서버가 바뀌면 토폴로지 전체에서 고유한 GTID를 기준으로 삼아야 합니다.",
    "기존 행은 스냅샷으로 먼저 읽습니다. binlog에는 전체 이력이 없기 때문입니다. snapshot.mode=initial이면 Debezium MySQL 커넥터는 전역 읽기 잠금 아래 현재 binlog 위치를 읽고, REPEATABLE READ 트랜잭션으로 행을 읽어 op가 r인 이벤트로 보낸 뒤, 그 위치부터 스트리밍합니다. 오래 멈춘 사이 binlog가 지워지면 저장된 위치에서 이어 읽을 수 없고, snapshot.mode=when_needed면 새 스냅샷을 찍습니다. 이 시뮬레이션에서 no_data로 시작하면 한 번도 바뀌지 않은 행 2가 복제본에 없습니다.",
    "삭제는 delete 이벤트와 tombstone 두 레코드로 옵니다. delete 이벤트의 before에는 지운 행이 담기고, 이어지는 tombstone은 같은 키에 값이 null입니다(tombstones.on.delete, 기본 true). Kafka 로그 컴팩션은 tombstone을 보고 그 키의 이전 메시지를 지우고, 일정 시간 뒤 tombstone도 지웁니다. PostgreSQL은 테이블의 REPLICA IDENTITY가 DEFAULT면 before에 기본 키 컬럼만 담기므로, 지운 행 전체가 필요하면 FULL로 바꿉니다.",
    "스키마 변경은 DB마다 다르게 다룹니다. MySQL binlog에는 DDL도 남아서, 커넥터가 DDL을 파싱해 binlog 위치와 함께 스키마 이력 토픽(schema.history.internal.kafka.topic)에 기록하고, 재시작할 때 이를 다시 읽어 그 위치의 테이블 구조를 복원합니다. PostgreSQL 논리 디코딩은 DDL을 지원하지 않아 커넥터가 DDL 변경 이벤트를 보낼 수 없습니다.",
  ],
  cases: [
    {
      title: "Shopify: 샤딩된 MySQL 모놀리스",
      scenario:
        "100개가 넘는 MySQL 샤드를 Debezium으로 캡처합니다. 샤드마다 커넥터를 두어 변경을 Kafka로 보내고, Kubernetes 파드 12개에서 커넥터 약 150개를 돌립니다. 2020년 블랙 프라이데이와 사이버 먼데이에 평균 초당 약 65,000건, 최대 100,000건을 처리했습니다. 초기 스냅샷은 읽기 잠금을 잡아 읽기 복제본에서 실행하고, 토픽은 기본 키로 파티션해 같은 행의 이벤트가 한 파티션에 모입니다.",
      sourceLabel: "Shopify Engineering: Capturing Every Change From Shopify's Sharded Monolith",
      sourceUrl: "https://shopify.engineering/capturing-every-change-shopify-sharded-monolith",
    },
    {
      title: "Netflix DBLog: 워터마크로 스냅샷과 로그를 섞기",
      scenario:
        "스냅샷 청크를 로그 이벤트 사이에 끼워 넣어 스트리밍을 멈추지 않습니다. 로그 처리를 잠시 멈추고 워터마크 테이블에 낮은 워터마크를 쓴 뒤, 기본 키 순으로 청크를 select하고 높은 워터마크를 씁니다. 두 워터마크 사이에 로그에서 바뀐 기본 키는 청크에서 빼서, 오래된 값이 최신 변경을 덮지 않게 합니다. 잠금을 쓰지 않고, 마지막으로 끝낸 청크를 저장해 멈췄다 이어 갈 수 있습니다.",
      sourceLabel: "arXiv: DBLog: A Watermark Based Change-Data-Capture Framework",
      sourceUrl: "https://arxiv.org/abs/2010.12597",
    },
    {
      title: "LinkedIn Databus",
      scenario:
        "원본 DB의 커밋 순서와 트랜잭션 단위를 지켜 변경을 전달합니다. Oracle과 MySQL에서 변경을 읽습니다. 너무 뒤처진 컨슈머에게는 합쳐진 스냅샷을, 데이터가 없는 새 컨슈머에게는 Bootstrap 서비스의 스냅샷을 준 뒤 relay에서 따라잡게 합니다. 2013년 공개 당시 최신 버전이 2011년부터 LinkedIn 운영에서 돌고 있었습니다.",
      sourceLabel:
        "LinkedIn Engineering: Open sourcing Databus: LinkedIn's low latency change data capture system",
      sourceUrl:
        "https://engineering.linkedin.com/data-replication/open-sourcing-databus-linkedins-low-latency-change-data-capture-system",
    },
  ],
  alternatives: [
    {
      name: "트랜잭셔널 아웃박스",
      slug: "transactional-outbox",
      reason:
        "이벤트 계약을 테이블 구조와 떼어 두고 싶을 때 씁니다. 업무 변경과 같은 트랜잭션에서 이벤트를 아웃박스 테이블에 쓰고, 릴레이가 그 테이블만 읽습니다. 릴레이로 CDC를 써도 됩니다.",
    },
    {
      name: "이벤트 소싱",
      reason:
        "이벤트를 상태의 원본으로 둘 때 씁니다. CDC는 테이블 상태에서 변경을 뽑고, 이벤트 소싱은 이벤트를 먼저 저장하고 상태를 그로부터 만듭니다.",
    },
    {
      name: "2단계 커밋",
      slug: "two-phase-commit",
      reason:
        "다른 저장소가 원본과 같은 순간에 바뀌어야 할 때 씁니다. 두 저장소가 XA 같은 분산 트랜잭션을 지원해야 하고, 참여자는 결정이 날 때까지 잠금을 잡습니다.",
    },
  ],
};
