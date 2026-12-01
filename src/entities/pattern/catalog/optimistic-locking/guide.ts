import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/optimistic-locking.tsv
// DB 동작은 research/verify/optimistic-locking/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
// "이 시뮬레이션에서"로 시작하는 숫자는 simulation.ts의 경합 모델에서 나온 값이고 DB 측정값이 아닙니다.
export const guide: PatternGuide = {
  origin:
    "Martin Fowler의 『Patterns of Enterprise Application Architecture』에 David Rice가 쓴 Optimistic Offline Lock 패턴이 있습니다. 충돌을 감지하면 그 트랜잭션을 되돌려 동시에 진행되는 비즈니스 트랜잭션 사이의 충돌을 막는다는 정의입니다. Jakarta Persistence 명세는 데이터마다 버전 번호나 타임스탬프를 두고, 읽을 때 받은 값을 쓸 때 확인하고 올리는 방식으로 정의합니다.",
  whenToUse: [
    "충돌이 드문 쓰기입니다. 읽는 동안 아무것도 잠그지 않으므로 다른 요청이 기다리지 않습니다. Jakarta Persistence 명세도 낙관적 잠금이 보통 중간 정도의 경합에 맞다고 씁니다. 이 시뮬레이션에서 작성자 8명이 5초에 걸쳐 나눠 도착하면 충돌이 한 번도 없었습니다.",
    "읽기와 쓰기가 다른 요청에 있습니다. 화면에 띄운 값을 사용자가 고쳐 저장하는 경우입니다. HTTP에서는 GET 응답의 ETag를 PUT의 If-Match로 돌려보내고, 서버는 태그가 맞지 않으면 쓰지 않고 412 Precondition Failed를 줍니다. RFC 9110은 If-Match의 용도로 갱신 손실 방지를 들고, RFC 6585의 428 Precondition Required로 조건 없는 쓰기를 거절할 수 있습니다.",
    "저장소가 행 잠금을 주지 않습니다. DynamoDB의 조건식, Amazon S3의 If-Match, Kubernetes의 resourceVersion, Elasticsearch의 if_seq_no가 모두 쓸 때 비교하는 방식입니다. 트랜잭션을 열어 둘 수 없는 API에서도 같은 방법으로 덮어쓰기를 막습니다.",
  ],
  whenNotToUse: [
    "같은 레코드에 쓰기가 몰립니다. 한 번에 한 작성자만 이기므로 나머지는 읽기와 작업을 다시 합니다. Marc Brooker(AWS)는 작성자 N명이 경합하면 한 라운드에 하나씩 성공해 시스템 전체 작업이 N²으로 는다고 설명합니다. 이 시뮬레이션에서 작업 200ms인 작성자 16명이 100ms 안에 몰리면 충돌이 62번 나고 9명이 5번 시도 끝에 포기했습니다. 이 시뮬레이션에서 같은 조건의 비관적 잠금은 충돌 없이 줄을 섰고 가장 오래 기다린 작성자가 2.9초를 기다렸습니다.",
    "읽기와 쓰기 사이에 되돌릴 수 없는 일을 합니다. 결제나 메일 발송을 한 뒤 버전 검사에서 지면, 재시도가 그 일을 한 번 더 합니다. 이런 작업은 비관적 잠금으로 순서를 세우거나, 쓰기가 이긴 뒤에 외부 호출을 합니다.",
    "새 값을 SQL 한 문장으로 쓸 수 있습니다. UPDATE products SET stock = stock - 1 WHERE id = 1 AND stock >= 1은 읽지 않으므로 버전이 필요 없습니다. 바뀐 행 수로 성공을 판단합니다.",
  ],
  tradeoffs: [
    "바뀐 행 수를 반드시 확인합니다. 버전이 맞지 않는 UPDATE는 오류가 아니라 0행 변경으로 끝납니다. 실행 결과 PostgreSQL 17 READ COMMITTED와 MySQL 8.4 InnoDB REPEATABLE READ, READ COMMITTED에서 T2의 UPDATE ... WHERE version = 1이 오류 없이 0행을 바꿨습니다. MySQL은 기본으로 실제로 바뀐 행 수를 돌려주고, CLIENT_FOUND_ROWS를 켜면 조건에 맞은 행 수를 돌려줍니다. 버전을 매번 올리면 두 값이 같습니다.",
    "상대가 아직 커밋하지 않았으면 먼저 기다립니다. UPDATE 자체는 행 잠금을 잡기 때문입니다. 실행 결과 T1의 쓰기가 커밋 전일 때 T2의 UPDATE는 약 1.35초 기다렸다가, T1이 커밋하자 0행을 바꿨습니다. PostgreSQL READ COMMITTED는 기다린 뒤 새 버전의 행으로 WHERE를 다시 평가합니다. 잠그지 않는 구간은 읽기부터 쓰기 직전까지이므로, 쓴 뒤에는 바로 커밋합니다.",
    "PostgreSQL REPEATABLE READ에서는 충돌이 오류로 납니다. 실행 결과 상대가 먼저 커밋했든 커밋 전이었든 T2의 UPDATE가 0행 변경 대신 40001 could not serialize access due to concurrent update로 실패했습니다. 0행과 40001을 모두 충돌로 다루고, 새 트랜잭션에서 다시 읽어야 합니다. 실행 결과 모든 경우에 새 트랜잭션의 재시도가 버전 2를 읽고 이겨 최종 버전이 3이 됐습니다.",
    "충돌하면 다시 읽고 다시 계산합니다. 처음 계산한 값을 새 버전에 그대로 쓰면 상대의 변경을 덮어씁니다. JPA는 @Version 필드를 자동으로 비교하고, 충돌하면 OptimisticLockException을 던지며 트랜잭션을 롤백 대상으로 표시합니다. 명세는 새 트랜잭션에서 다시 읽고 재시도하는 것을 대응으로 듭니다. 검사가 flush나 커밋 때까지 미뤄질 수 있으므로, 직접 처리하려면 flush를 호출해 예외를 앞당깁니다.",
    "재시도 횟수에 상한을 두고 간격에 지터를 넣습니다. 같은 간격으로 다시 시도하면 같은 작성자들이 다시 부딪힙니다. Brooker의 시뮬레이션에서 경합하는 클라이언트 100개에 Full Jitter를 쓰자 지터 없는 지수 백오프보다 호출 수가 절반 넘게 줄었습니다. 상한에 닿으면 409나 412로 충돌을 알려 사용자가 새 값을 보고 다시 결정하게 합니다.",
  ],
  cases: [
    {
      title: "Kubernetes: resourceVersion과 409 Conflict",
      scenario:
        "API 서버가 낡은 resourceVersion의 PUT을 거절합니다. PUT 요청에는 클라이언트가 읽은 객체의 resourceVersion을 실어야 하고, 그사이 객체가 바뀌었으면 API 서버가 409 Conflict를 돌려줍니다. 문서는 이를 갱신 손실 감지 수단으로 설명합니다.",
      sourceLabel: "Kubernetes docs: Kubernetes API Concepts",
      sourceUrl: "https://kubernetes.io/docs/reference/using-api/api-concepts/",
    },
    {
      title: "Amazon S3: If-Match 조건부 쓰기",
      scenario:
        "객체를 ETag가 그대로일 때만 덮어씁니다. PutObject에 If-Match 헤더로 ETag를 보내면 S3가 현재 객체의 ETag와 비교하고, 다르면 412 Precondition Failed로 실패합니다. 동시 요청에서는 409 Conflict가 올 수도 있고, 버킷 정책으로 조건부 쓰기를 강제할 수 있습니다.",
      sourceLabel: "Amazon S3 User Guide: How to prevent object overwrites with conditional writes",
      sourceUrl: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html",
    },
    {
      title: "Amazon DynamoDB: 버전 속성과 조건식",
      scenario:
        "SDK가 버전 속성으로 조건부 쓰기를 만듭니다. Java SDK의 DynamoDBMapper는 @DynamoDBVersionAttribute 속성을 저장할 때마다 올리고, 서버의 버전과 같을 때만 갱신이나 삭제를 성공시킵니다. 조건이 맞지 않으면 UpdateItem이 ConditionalCheckFailedException으로 실패합니다.",
      sourceLabel: "Amazon DynamoDB Developer Guide: Optimistic locking with version number",
      sourceUrl:
        "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBMapper.OptimisticLocking.html",
    },
    {
      title: "Elasticsearch: if_seq_no와 if_primary_term",
      scenario:
        "문서를 읽은 뒤 바뀌지 않았을 때만 고칩니다. 모든 변경에는 주 샤드가 붙인 순번(sequence number)과 primary term이 있습니다. 읽을 때 받은 두 값을 index, update, delete API의 if_seq_no와 if_primary_term에 넣으면, 그사이 다른 변경이 없었을 때만 문서를 고칩니다.",
      sourceLabel: "Elasticsearch Reference: Optimistic concurrency control",
      sourceUrl:
        "https://www.elastic.co/guide/en/elasticsearch/reference/current/optimistic-concurrency-control.html",
    },
  ],
  alternatives: [
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "같은 행에 쓰기가 몰리거나 다시 하기 비싼 작업일 때. SELECT ... FOR UPDATE로 미리 잠가 실패 대신 기다리게 합니다.",
    },
    {
      name: "갱신 손실",
      slug: "lost-update",
      reason:
        "낙관적 잠금이 막는 문제입니다. 버전이 바뀌었으면 쓰기를 실패시켜 덮어쓰기를 막습니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "버전 충돌로 실패한 쓰기는 다시 읽고 재시도해야 끝납니다. 몇 번, 어떤 간격으로 할지는 재시도 정책이 정합니다.",
    },
    {
      name: "지터",
      slug: "jitter",
      reason:
        "충돌한 작성자들이 같은 간격으로 다시 부딪히는 것을 막습니다. 경합이 클수록 효과가 큽니다.",
    },
    {
      name: "멱등 키",
      slug: "idempotency-key",
      reason:
        "새 자원을 만드는 요청이거나 재시도에 첫 결과를 돌려줘야 할 때. 버전 검사는 응답을 잃은 재시도에도 충돌을 돌려주므로, 클라이언트가 자원을 다시 읽어 자기 변경이 반영됐는지 확인해야 합니다.",
    },
  ],
};
