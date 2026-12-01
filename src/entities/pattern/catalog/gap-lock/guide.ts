import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/gap-lock.tsv
// DB 동작은 research/verify/gap-lock/results.tsv와 verify-snippets.log의 실제 실행 결과입니다 (mysql:8.4.13, postgres:17.12).
export const guide: PatternGuide = {
  origin:
    "MySQL InnoDB 문서의 용어입니다. 갭은 인덱스 레코드 사이의 빈 구간이고, 갭 잠금은 그 구간에 다른 트랜잭션이 행을 넣지 못하게 합니다. next-key 잠금은 인덱스 레코드 잠금과 그 앞 갭 잠금을 합친 것입니다. 마지막 구간은 실제 값보다 큰 supremum 가상 레코드에 걸립니다. InnoDB는 REPEATABLE READ에서 검색과 인덱스 스캔에 next-key 잠금을 써서 팬텀 행을 막습니다. PostgreSQL에는 이런 잠금이 없습니다.",
  whenToUse: [
    "없는 행을 잠금 읽기로 확인하고 넣습니다. 중복 요청 확인이나 빈 예약 확인이 해당합니다. SELECT ... FOR UPDATE가 0행을 돌려줘도 InnoDB REPEATABLE READ는 그 키가 들어갈 갭을 잠급니다. 실행 결과 room = 25 잠금은 X,GAP 잠금을 (20, 30) 갭에 걸었고, room 25 INSERT는 T1의 커밋까지 기다렸습니다. 다른 갭인 room 15와 35는 기다리지 않았습니다.",
    "InnoDB에서 INSERT가 기다리거나 1213으로 실패합니다. 원인이 다른 트랜잭션의 갭 잠금인지는 performance_schema.data_locks에서 보입니다. 실행 결과 기다리는 INSERT는 LOCK_MODE X,GAP,INSERT_INTENTION, LOCK_STATUS WAITING으로 나왔습니다.",
    "고유하지 않은 인덱스나 범위 조건으로 잠급니다. InnoDB는 훑은 인덱스 범위를 next-key 잠금과 갭 잠금으로 잠급니다. 실행 결과 room = 20 잠금은 레코드 20과 앞 갭에 X, 뒤 갭에 X,GAP을 걸었고, room 15와 25 INSERT가 모두 기다렸습니다.",
    "InnoDB 격리 수준을 고릅니다. 기본값 REPEATABLE READ와 달리 READ COMMITTED는 검색과 인덱스 스캔에 갭 잠금을 쓰지 않습니다. 외래 키 검사와 중복 키 검사에만 남습니다.",
  ],
  whenNotToUse: [
    "PostgreSQL에는 갭 잠금이 없습니다. FOR UPDATE는 돌려준 행만 잠급니다. 실행 결과 READ COMMITTED와 REPEATABLE READ 모두 room = 25 FOR UPDATE 뒤의 room 25 INSERT가 기다리지 않았습니다. SERIALIZABLE의 술어 잠금(SIReadLock)은 아무것도 막지 않습니다.",
    "고유 인덱스로 한 행을 찾으면 갭을 잠그지 않습니다. 문서상 레코드 잠금만 겁니다. 실행 결과 id = 2 잠금은 X,REC_NOT_GAP 하나였고 room 15와 25 INSERT가 기다리지 않았습니다. 찾는 행이 없거나 다중 열 고유 인덱스의 일부 열로 찾으면 갭을 잠급니다.",
    "일반 SELECT는 SERIALIZABLE이 아니면 잠그지 않습니다. READ COMMITTED와 REPEATABLE READ의 SELECT는 일관 읽기(consistent read)라 잠금을 걸지 않습니다. 갭 잠금은 FOR UPDATE, FOR SHARE, UPDATE, DELETE, INSERT 검사에서 생깁니다. SERIALIZABLE은 autocommit이 꺼져 있으면 일반 SELECT를 FOR SHARE로 바꿉니다.",
  ],
  tradeoffs: [
    "갭 잠금끼리는 충돌하지 않아 교착이 생깁니다. 문서상 공유와 배타 갭 잠금은 차이가 없고 서로 막지 않습니다. 실행 결과 두 트랜잭션의 room = 25 FOR UPDATE가 같은 갭에 X,GAP을 함께 잡았습니다. 이어서 T1의 INSERT가 T2의 갭을 기다리는 동안 T2가 INSERT하자 T2가 ERROR 1213 (40001)로 되돌려졌습니다.",
    "다른 값을 넣는 INSERT끼리는 같은 갭이어도 기다리지 않습니다. INSERT는 넣기 전에 삽입 의도 잠금을 거는데, 이 잠금끼리는 위치가 다르면 충돌하지 않습니다. 실행 결과 room 22와 27 INSERT가 서로 기다리지 않았습니다. 삽입 의도 잠금을 막은 것은 다른 트랜잭션의 갭 잠금(X,GAP)과 next-key 잠금(X)이었습니다.",
    "맞는 인덱스가 없으면 표 전체를 잠급니다. 문서상 표 전체를 훑으면 모든 행이 잠겨 다른 사용자의 INSERT가 모두 막힙니다. 실행 결과 인덱스 없는 guest = 'b' 잠금은 PRIMARY의 모든 레코드와 supremum에 X를 걸었고 모든 INSERT가 기다렸습니다. READ COMMITTED에서는 WHERE 평가 뒤 맞지 않는 행의 잠금이 풀려 id 2의 X,REC_NOT_GAP만 남았습니다.",
    "READ COMMITTED는 갭 잠금을 끄는 대신 팬텀과 중복을 허용합니다. 실행 결과 InnoDB READ COMMITTED에서 확인 후 INSERT는 room 25를 두 번 넣었고, PostgreSQL도 같았습니다. 중복을 막아야 하면 고유 키에 맡깁니다. 고유 키로 넣으면 실행 결과 두 번째 INSERT가 S,REC_NOT_GAP 잠금으로 기다린 뒤 1062로 실패했고 교착은 없었습니다.",
    "잠긴 범위는 data_locks로 확인합니다. 실행 결과 LOCK_MODE X는 next-key, X,GAP은 갭만, X,REC_NOT_GAP은 레코드만 잠갔고, INSERT_INTENTION은 INSERT가 거는 삽입 의도 잠금이었습니다. 기다리는 쪽은 LOCK_STATUS가 WAITING입니다. LOCK_DATA의 supremum pseudo-record는 마지막 값 뒤 갭입니다. innodb_status_output_locks를 켜면 SHOW ENGINE INNODB STATUS에도 잠금이 나옵니다.",
  ],
  cases: [
    {
      title: "KINTO Technologies: 결제 중복 확인의 교착 상태",
      scenario:
        "없는 행을 확인한 FOR UPDATE가 결제 INSERT를 교착시켰습니다. 인기 상품 출시로 결제 요청이 몰리자 Aurora MySQL 3에서 Deadlock found 오류가 나 카드 결제가 실패했고, 교착은 약 30분 뒤 저절로 풀렸습니다. 고유 인덱스가 있는 request_id의 중복을 SELECT ... FOR UPDATE로 확인한 뒤 INSERT했는데, 행이 없어 갭이 잠겼고 두 요청이 서로의 삽입 의도 잠금을 막았습니다. 요청이 오면 바로 행을 넣고 커밋하도록 바꿨습니다.",
      sourceLabel:
        "KINTO Tech Blog: 本番環境で発生したAurora MySQL 3系のデッドロックの原因を調査した話",
      sourceUrl: "https://blog.kinto-technologies.com/posts/2024-12-11-mysql-deadlock/",
    },
    {
      title: "Yelp: DELETE 뒤 INSERT의 교착 상태",
      scenario:
        "서로 다른 키를 지우고 넣는 두 트랜잭션이 교착했습니다. 사진 추가 코드가 DELETE로 기존 행을 지우고 INSERT했는데, 빈 범위에서 두 DELETE의 갭 잠금이 공존한 뒤 서로의 INSERT를 막았습니다. 글은 SELECT FOR UPDATE도 같은 잠금을 잡아 피할 수 없다고 보고 재시도를 권했습니다.",
      sourceLabel: "Yelp Engineering Blog: MySQL Minutiae & InnoDB Internals (2011)",
      sourceUrl:
        "https://engineeringblog.yelp.com/2011/03/we-store-the-vast-majority-of-our-data-at-yelp-in-mysql-during-normal-traffic-hours-were-issuing-tens-of-thousands-of-state.html",
    },
    {
      title: "Shopify: 기본 키를 바꿔 갭 겹침 줄이기",
      scenario:
        "계정별로 나눈 작업끼리도 갭 잠금이 겹쳐 교착했습니다. 일괄 upsert가 순차 id의 기본 키에서 갭 잠금을 잡아, 다른 계정의 레코드를 다루는 프로세스끼리 충돌했습니다. account 열과 기존 id를 합친 복합 기본 키로 바꿔 갭이 계정 안에 머물게 했고, 넣어 두었던 인위적 지연을 없애 처리량이 올랐습니다.",
      sourceLabel:
        "Shopify Engineering: Mitigating Deadlocks in high concurrency environments (2024)",
      sourceUrl:
        "https://shopify.engineering/mitigating-deadlocks-in-high-concurrency-environments",
    },
    {
      title: "MySQL 버그 #99138: 배타 갭 잠금 요청",
      scenario:
        "같은 순서로 실행해도 갭 잠금 교착이 납니다. MySQL 8.0.19에서 두 세션이 고유하지 않은 인덱스의 없는 id 1과 2를 각각 FOR UPDATE로 확인하고 넣자 ERROR 1213이 났고, 보고자는 배타적인 갭 잠금을 요청했습니다. MySQL 검증 팀은 InnoDB가 2001년부터 이렇게 동작했고 배타 갭 잠금은 성능을 크게 떨어뜨린다고 답하며 트랜잭션을 다시 보내라고 권했습니다. 보고는 Not a Bug로 닫혔습니다.",
      sourceLabel: "MySQL Bugs: #99138 Gap locking behavior leads to unavoidable deadlocks",
      sourceUrl: "https://bugs.mysql.com/99138",
    },
  ],
  alternatives: [
    {
      name: "팬텀 리드",
      slug: "phantom-read",
      reason:
        "갭 잠금이 막는 현상입니다. InnoDB REPEATABLE READ의 범위 FOR UPDATE가 범위 안 INSERT를 막는 과정은 팬텀 리드 항목에 있습니다.",
    },
    {
      name: "교착 상태",
      slug: "deadlock",
      reason:
        "갭 잠금이 자주 만드는 결과입니다. 같은 갭을 잡은 두 트랜잭션이 각자 INSERT하면 InnoDB가 한쪽을 1213으로 되돌립니다.",
    },
    {
      name: "B-트리 인덱스",
      slug: "b-tree-index",
      reason:
        "잠금 범위는 인덱스가 정합니다. 맞는 인덱스가 없으면 InnoDB는 표 전체를 훑으며 모든 행과 갭을 잠급니다.",
    },
    {
      name: "트랜잭션 격리 수준",
      slug: "isolation-levels",
      reason:
        "격리 수준이 갭 잠금 사용을 정합니다. InnoDB는 REPEATABLE READ에서 갭 잠금을 쓰고 READ COMMITTED에서 대부분 끕니다. 끄면 팬텀 행이 생길 수 있습니다.",
    },
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "FOR UPDATE로 미리 잠그는 방식입니다. InnoDB REPEATABLE READ에서 범위 조건이면 행이 없는 갭까지 잠깁니다.",
    },
  ],
};
