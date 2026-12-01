import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/idempotency-key.tsv
// idempotency_keys.sql과 TypeScript 예제는 research/verify/idempotency-key가 PostgreSQL 17.12에서 실행합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "멱등하지 않은 요청을 재시도해야 할 때 씁니다. 결제나 주문을 만드는 POST는 응답만 사라져도 클라이언트가 결과를 모릅니다. Stripe는 연결 전 실패, 서버 처리 중 실패, 처리 뒤 응답 유실을 구분하는데, 클라이언트에게는 셋이 똑같이 보입니다. 같은 키로 다시 보내면 어느 경우든 한 번만 반영됩니다. 이 시뮬레이션에서 응답을 잃은 결제를 키 없이 재시도하면 두 번 청구됩니다.",
    "클라이언트가 재시도를 정하는 공개 API에 씁니다. Stripe와 Adyen은 Idempotency-Key 헤더를, AWS EC2는 ClientToken 파라미터를 받습니다. AWS SDK와 CLI는 토큰을 생략하면 하나 만들어 재시도에 다시 씁니다.",
    "재시도에도 첫 결과와 같은 응답을 줘야 할 때 씁니다. AWS Builders' Library는 같은 요청 식별자에는 의미가 같은 응답을 돌려주라고 합니다. 이미 있다는 오류(ResourceAlreadyExists)를 주면 호출자는 그 자원을 자기가 만들었는지 알 수 없기 때문입니다.",
  ],
  whenNotToUse: [
    "이미 멱등한 요청에는 필요 없습니다. RFC 9110은 PUT, DELETE와 GET 같은 안전한 메서드를 멱등하다고 정의합니다. Stripe API v1도 GET과 DELETE에는 키가 효과가 없으니 보내지 말라고 합니다.",
    "브로커가 다시 보낸 메시지에는 멱등 컨슈머를 씁니다. 재전송은 클라이언트가 아니라 브로커가 하므로 키를 붙일 쪽이 없습니다. 컨슈머가 메시지 id를 기록해 거릅니다.",
    "보관 기간이 지나 올 재시도는 키로 막지 못합니다. 키가 지워진 뒤에는 같은 키도 새 요청으로 실행됩니다. Stripe는 24시간 안에만 같은 키로 재시도하고, 그 뒤에도 결과를 모르면 객체 조회와 웹훅으로 결과를 맞춰 보라고 합니다.",
  ],
  tradeoffs: [
    "키는 작업마다 하나 만들어 모든 시도에 씁니다. 시도마다 새 키를 만들면 서버는 재시도를 새 작업으로 봅니다. Stripe는 V4 UUID처럼 충분히 무작위인 값이나 장바구니 id처럼 작업에 붙은 값을 권합니다. SDK 호출이나 프로세스 재시작을 넘어 재시도하면 키를 저장해 두고 다시 씁니다.",
    "같은 키의 동시 요청은 하나만 실행합니다. 첫 요청이 끝나기 전에 재시도가 오면 IETF 초안은 409를 권합니다. Stripe도 같은 키의 요청이 실행 중이면 409를 주고, 클라이언트는 기다렸다가 같은 키로 다시 보냅니다. 예제는 INSERT ... ON CONFLICT DO NOTHING으로 키를 차지하고, PostgreSQL은 같은 키의 INSERT가 커밋되지 않았으면 끝날 때까지 기다립니다. 이 시뮬레이션에서 409를 받은 재시도는 다음 시도에 저장된 201을 받습니다.",
    "키가 같고 내용이 다르면 거절합니다. 서버는 요청 본문의 지문(fingerprint)을 키와 함께 저장해 비교합니다. IETF 초안은 이때 422를 권하고, Stripe는 idempotency_error, AWS EC2는 IdempotentParameterMismatch를 돌려줍니다. 지문이 없으면 다른 요청에 첫 요청의 결과를 돌려주게 됩니다.",
    "보관 기간이 재시도할 수 있는 시간을 정합니다. Stripe API v1은 키를 최소 24시간, v2는 30일, Adyen은 7일에서 14일 동안 둡니다. IETF 초안은 만료 정책을 문서로 공개하라고 합니다. 이 시뮬레이션에서 재시도가 보관 기간보다 늦게 오면 키가 있어도 두 번 청구됩니다.",
    "키 기록과 업무 변경은 한 트랜잭션에 넣습니다. AWS Builders' Library는 키 기록과 변경이 함께 일어나거나 함께 일어나지 않아야 한다고 말합니다. 외부 API 호출처럼 트랜잭션에 넣을 수 없는 변경이 있으면, Brandur Leach의 구현은 단계별 복구 지점(recovery_point)을 키 행에 남겨 재시도가 이어서 진행하게 합니다. 잠금을 쥔 서버가 죽은 키를 다른 요청이 넘겨받는 것도 이런 이어가기가 있을 때만 안전합니다.",
  ],
  cases: [
    {
      title: "Stripe API: v1의 응답 저장과 v2의 재실행",
      scenario:
        "Stripe는 버전마다 재시도를 다르게 처리합니다. API v1은 엔드포인트 실행이 시작된 뒤 첫 요청의 상태 코드와 본문을 저장해 500까지 그대로 돌려주고, 저장된 응답에는 Idempotent-Replayed: true 헤더를 붙입니다. 검증 실패나 동시 실행 충돌은 실행 전이라 저장하지 않습니다. API v2는 30일 안의 재시도에서 실패했던 작업을 다시 실행해 갱신된 응답을 줍니다.",
      sourceLabel: "Stripe docs: Advanced error handling, API v2 overview",
      sourceUrl: "https://docs.stripe.com/error-low-level#idempotency",
    },
    {
      title: "Amazon EC2: ClientToken",
      scenario:
        "EC2 API 다수가 ClientToken으로 한 번만 실행됩니다. 토큰은 대소문자를 구분하는 64자 이하의 ASCII 문자열입니다. 같은 토큰에 다른 파라미터가 오면 IdempotentParameterMismatch로 실패합니다. RunInstances는 가용 영역을 지정하면 영역별로, 지정하지 않으면 리전별로 멱등합니다.",
      sourceLabel: "Amazon EC2 Developer Guide: Ensuring idempotency in Amazon EC2 API requests",
      sourceUrl: "https://docs.aws.amazon.com/ec2/latest/devguide/ec2-api-idempotency.html",
    },
    {
      title: "Adyen: 회사 계정 단위의 키",
      scenario:
        "결제 API가 idempotency-key 헤더로 중복 처리를 막습니다. 키는 64자 이하이고 첫 제출 뒤 7일에서 14일 동안 유효하며, 회사 계정 단위로 저장됩니다. 같은 키의 요청이 처리 중이면 오류 코드 704와 함께 422나 409를 돌려줍니다. 응답에 transient-error: true가 있으면 같은 키로 나중에 재시도합니다.",
      sourceLabel: "Adyen docs: API idempotency",
      sourceUrl: "https://docs.adyen.com/development-resources/api-idempotency",
    },
    {
      title: "Brandur Leach: PostgreSQL로 만든 Stripe식 멱등 키",
      scenario:
        "PostgreSQL 테이블 하나로 키, 잠금, 응답을 관리합니다. idempotency_keys 행에 locked_at, 요청 파라미터, 응답 코드와 본문, 복구 지점을 두고 (user_id, idempotency_key)에 유일 인덱스를 겁니다. 잠긴 키에 온 요청에는 409를 주고, 오래된 키는 약 72시간 뒤 지우는 작업을 제안합니다.",
      sourceLabel: "Brandur Leach: Implementing Stripe-like Idempotency Keys in Postgres",
      sourceUrl: "https://brandur.org/idempotency-keys",
    },
  ],
  alternatives: [
    {
      name: "멱등 컨슈머",
      slug: "idempotent-consumer",
      reason:
        "중복이 API 호출이 아니라 메시지 재전송에서 올 때. 클라이언트 키 대신 메시지 id를 처리 기록 테이블에 남겨 거릅니다.",
    },
    {
      name: "낙관적 잠금",
      slug: "optimistic-locking",
      reason:
        "새로 만드는 요청이 아니라 기존 자원을 바꾸는 요청일 때. 읽은 버전을 조건으로 쓰면, 반영된 요청을 다시 보내도 버전이 달라 쓰기가 실패합니다. 재시도는 첫 결과 대신 충돌을 받으므로, 클라이언트는 자원을 다시 읽어 자기 변경이 반영됐는지 확인해야 합니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "어떤 실패를 몇 번 다시 보낼지 정할 때. 멱등 키는 재시도를 안전하게 만들 뿐, 재시도 횟수와 간격은 재시도 정책이 정합니다.",
    },
  ],
};
