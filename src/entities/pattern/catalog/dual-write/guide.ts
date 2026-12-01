import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/dual-write.tsv
export const guide: PatternGuide = {
  whenToUse: [
    "검색 결과나 캐시 값이 DB와 다르고 저절로 맞춰지지 않습니다. 요청 처리 코드가 DB에 커밋한 뒤 Elasticsearch, Redis, Kafka에 따로 쓰는 구조에서 나타납니다. 같은 행이 다시 갱신되기 전까지 틀린 값이 남습니다.",
    "같은 행을 동시에 고치는 요청이 있습니다. Kleppmann은 두 클라이언트가 같은 키를 A와 B로 바꾸는 쓰기가 두 저장소에 다른 순서로 도착하면, 한쪽은 A, 다른 쪽은 B로 남아 영구히 어긋난다고 설명합니다. 이 시뮬레이션에서 DB는 A, B 순서로 커밋했는데 A의 인덱스 쓰기가 B보다 늦게 도착하면 DB는 120, 인덱스는 100으로 끝납니다.",
    "커밋과 두 번째 쓰기 사이에 프로세스가 죽을 수 있습니다. Confluent 강의는 저장이 끝나고 발행하기 전에 애플리케이션이 죽으면 DB는 바뀌었는데 이벤트는 나가지 않는다고 설명합니다. 무엇을 다시 보내야 하는지 적힌 곳이 없어 재시작해도 복구되지 않습니다.",
    "트랜잭션 안에서 두 번째 쓰기를 먼저 합니다. Confluent 강의는 DB와 메시징 플랫폼에 걸친 트랜잭션은 없어서, 발행 뒤 커밋 전에 실패하면 이벤트는 이미 나갔는데 상태는 롤백된다고 설명합니다. 이 시뮬레이션의 index-first에서 B가 롤백되면 인덱스에는 DB가 가진 적 없는 120이 남습니다.",
  ],
  whenNotToUse: [
    "두 번째 저장소가 원본이 아니고 지워도 됩니다. Facebook은 memcache가 원본이 아니라 데이터를 버려도 된다고 보고, 캐시 값을 고치는 대신 지웁니다. 삭제는 멱등이라 여러 번 보내도 결과가 같습니다. 지운 자리를 동시에 채우는 요청이 오래된 값을 넣는 문제는 남아서 lease를 더했습니다.",
    "두 저장소를 한 트랜잭션으로 묶을 수 있습니다. 같은 DB 안의 두 테이블이면 로컬 트랜잭션 하나로 함께 커밋합니다. 양쪽이 XA 같은 분산 트랜잭션을 지원하면 2단계 커밋(two-phase-commit)으로 묶을 수 있지만, Kleppmann은 이를 지원하지 않는 저장소가 많다고 지적합니다.",
    "쓰기가 한 곳뿐이고 다른 시스템은 그 로그를 읽습니다. 변경 데이터 캡처나 아웃박스 릴레이처럼 별도 프로세스가 커밋된 변경을 옮기면 이중 쓰기가 아닙니다. 반영은 늦어지지만 커밋된 변경은 로그에 남아 빠지지 않고, 같은 행의 변경은 커밋 순서대로 옵니다.",
  ],
  tradeoffs: [
    "두 번째 쓰기를 재시도해도 고쳐지지 않습니다. 프로세스가 죽으면 재시도할 주체가 없고, 다시 보낼 기록도 없습니다. Confluent 강의는 두 쓰기를 떼어 한쪽이 다른 쪽에 의존하게 만드는 것이 핵심이라고 합니다. 아웃박스, CDC, 이벤트 소싱, 자기 이벤트 구독(listen to yourself)이 그 방법입니다.",
    "버전을 붙이면 순서 경합만 막습니다. Elasticsearch는 version_type=external일 때 저장된 버전보다 큰 버전만 반영하고, 작거나 같으면 409 충돌로 거절합니다. 커밋된 행 버전을 함께 보내면 늦게 도착한 오래된 쓰기가 거절됩니다. 이 시뮬레이션의 versioned 모드에서 순서가 뒤바뀌어도 인덱스는 120에 머물지만, B가 커밋 뒤 죽으면 여전히 100에 머뭅니다.",
    "DB에만 쓰고 나머지는 커밋 로그에서 만듭니다. Kleppmann은 DB 하나에만 쓰고 그 DB의 쓰기 로그를 얻으면 로그에 직접 쓰는 것만큼 잘 동작한다고 하고, 이를 변경 데이터 캡처(change-data-capture)라 부릅니다. 브로커로 보낼 메시지가 테이블 구조와 다른 계약이어야 하면 트랜잭셔널 아웃박스(transactional-outbox)를 씁니다. 커밋 후 발행과 발행 후 커밋이 어떻게 어긋나는지는 아웃박스 항목의 시뮬레이션이 단계별로 보여 줍니다.",
    "로그를 읽는 싱크도 버전으로 순서를 지킵니다. Confluent Elasticsearch 싱크 커넥터는 key.ignore=false면 레코드 키를 문서 id로, Kafka 오프셋을 외부 버전으로 써서 재전송이나 순서가 바뀐 쓰기를 거절합니다. write.method=upsert는 버전을 싣지 않습니다. behavior.on.null.values의 기본값은 FAIL이라 삭제를 뜻하는 tombstone에서 태스크가 멈추므로 delete로 바꿉니다.",
    "자기 이벤트 구독은 쓰기를 브로커 하나로 줄입니다. 서비스가 Kafka에만 쓰고 그 이벤트를 스스로 소비해 DB를 갱신합니다. Confluent 강의는 호출자가 응답을 받고 바로 조회하면 아직 반영되지 않은 값을 볼 수 있고, 나중에 검증이 실패하면 호출자가 이미 떠나 알 수 없다고 지적합니다.",
  ],
  cases: [
    {
      title: "Facebook memcache: lease와 커밋 로그 기반 무효화",
      scenario:
        "캐시 쓰기 경합은 lease로, 무효화는 커밋 로그로 처리합니다. 동시 갱신의 순서가 바뀌어 웹 서버가 오래된 값을 캐시에 넣는 문제(stale set)를, 캐시 미스 때 준 64비트 lease 토큰이 그 사이 삭제로 무효가 되면 쓰기를 거절해 막습니다. 지울 키는 커밋되는 SQL 문에 붙이고, DB마다 둔 mcsqueal 데몬이 커밋된 문에서 꺼내 보냅니다. 웹 서버가 직접 보내는 방식은 묶어 보내기에 덜 효율적이고, 잘못 라우팅된 삭제 같은 문제가 생겼을 때 복구할 수단이 적었습니다.",
      sourceLabel: "NSDI 2013: Scaling Memcache at Facebook",
      sourceUrl:
        "https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala",
    },
    {
      title: "Netflix: 이중 쓰기 대신 DBLog와 Delta",
      scenario:
        "여러 저장소를 이중 쓰기 대신 CDC로 맞춥니다. 서비스마다 MySQL, PostgreSQL, Aurora, Cassandra 같은 운영 DB와 검색용 Elasticsearch를 함께 씁니다. Netflix는 이를 맞추려던 이중 쓰기와 분산 트랜잭션에 실현성, 견고함, 유지보수의 한계가 있다고 보고 동기화 플랫폼 Delta와 CDC 프레임워크 DBLog를 만들었습니다. DBLog는 수십 개 마이크로서비스가 운영에서 씁니다.",
      sourceLabel: "arXiv: DBLog: A Watermark Based Change-Data-Capture Framework",
      sourceUrl: "https://arxiv.org/abs/2010.12597",
    },
    {
      title: "Airbnb SpinalTap: 검색 인덱싱 파이프라인",
      scenario:
        "검색 인덱스를 이중 쓰기 대신 변경 로그로 채웁니다. Airbnb는 요청 중에 이벤트나 RPC를 보내는 이중 쓰기로는 커밋 시점 순서와 트랜잭션 경계를 지킬 수 없다고 보고, 로그를 읽는 SpinalTap을 만들었습니다. 행 단위로 커밋 순서를 지키고 최소 한 번 전달합니다. 리뷰, 메시지함, 고객 지원 티켓 검색이 이를 써서 Elasticsearch 같은 검색 백엔드를 채웁니다.",
      sourceLabel: "Airbnb Tech Blog: Capturing Data Evolution in a Service-Oriented Architecture",
      sourceUrl:
        "https://medium.com/airbnb-engineering/capturing-data-evolution-in-a-service-oriented-architecture-72f7c643ee6f",
    },
  ],
  alternatives: [
    {
      name: "트랜잭셔널 아웃박스",
      slug: "transactional-outbox",
      reason:
        "다른 서비스에 보낼 메시지가 필요할 때 씁니다. 메시지를 업무 변경과 같은 트랜잭션에 저장하고 릴레이가 커밋 뒤 발행합니다.",
    },
    {
      name: "변경 데이터 캡처",
      slug: "change-data-capture",
      reason:
        "검색 인덱스나 캐시처럼 테이블 내용을 그대로 옮기면 될 때 씁니다. 애플리케이션은 DB에만 쓰고 커넥터가 커밋 로그를 읽어 보냅니다.",
    },
    {
      name: "이벤트 소싱",
      reason:
        "이벤트를 상태의 원본으로 저장해도 될 때 씁니다. 구독자가 저장된 이벤트를 읽으므로 따로 발행할 일이 없습니다.",
    },
    {
      name: "2단계 커밋",
      slug: "two-phase-commit",
      reason:
        "동기 원자성이 꼭 필요할 때 씁니다. 두 저장소가 모두 XA 같은 분산 트랜잭션을 지원해야 합니다. 참여자는 작업 중에 잡은 잠금을 결정이 날 때까지 쥐고, 그 전에는 바뀐 데이터를 내보내지 못합니다.",
    },
  ],
};
