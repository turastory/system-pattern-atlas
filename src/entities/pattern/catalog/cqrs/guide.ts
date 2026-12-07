import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/cqrs.tsv
// 실행 기록: research/verify/cqrs (PostgreSQL 17.12, Go 1.26; evidence/verify/cqrs)
export const guide: PatternGuide = {
  origin:
    "Greg Young이 소개한 패턴입니다. Bertrand Meyer의 명령 질의 분리(CQS)에서 왔고, 오래 CQS를 높은 수준에서 적용한 것으로 불리다가 다른 패턴으로 구분됐습니다. CQS는 메서드 하나가 상태를 바꾸거나 값을 돌려주거나 둘 중 하나만 하게 하고, CQRS는 객체 자체를 명령 쪽과 질의 쪽 둘로 나눕니다.",
  whenToUse: [
    "읽기와 쓰기의 모양과 부하가 크게 다를 때. Azure 설계 지침은 읽기와 쓰기의 성능과 확장 요구가 다르고 읽기가 쓰기보다 훨씬 많을 때 이 패턴이 특히 이롭다고 설명합니다. 이 항목의 기록에서 최근 7일 상품 매출 상위 10개를 쓰기 테이블 조인으로 구하면 41.56ms, 읽기 테이블에서 구하면 2.65ms였습니다.",
    "쓰기 쪽에 복잡한 업무 규칙이 있고 화면이 작업 단위일 때. Azure 지침은 명령을 상태 값 변경이 아니라 '호텔 방 예약' 같은 업무 작업으로 표현하라고 하고, 작업 기반 UI와 복잡한 도메인 모델에서 이 패턴이 이롭다고 설명합니다. 읽기 모델에는 업무 로직이나 검증이 없습니다.",
    "이미 이벤트로 변경을 남기고 있을 때. Azure 지침은 이벤트 소싱과 함께 쓰면 이벤트 저장소가 쓰기 모델이 되고, 읽기 모델은 같은 이벤트로 만든 구체화한 뷰가 된다고 설명합니다. 이벤트를 다시 재생하면 뷰를 새로 만들거나 바꿀 수 있습니다.",
  ],
  whenNotToUse: [
    "도메인이 단순하고 CRUD로 충분할 때. Fowler는 대부분의 시스템에서 CQRS가 위험한 복잡성을 더한다고 경고하고, Azure 지침도 도메인이나 업무 규칙이 단순하거나 단순한 CRUD 화면과 데이터 접근으로 충분하면 맞지 않는다고 설명합니다.",
    "시스템 전체를 한 번에 나누려 할 때. Fowler는 CQRS를 시스템 전체가 아니라 특정 부분에만 쓰라고 합니다. 바운디드 컨텍스트마다 모델링 방식을 따로 정하라는 뜻입니다.",
    "저장소를 나눴는데 쓴 직후 화면이 반드시 최신이어야 할 때. 읽기 저장소와 쓰기 저장소를 나누면 읽기 데이터가 최신 변경을 바로 보여 주지 못합니다. 이 항목의 기록에서 100ms마다 도는 프로젝터 뒤의 읽기 테이블은 쓰기 직후 조회 50번을 모두 놓쳤습니다.",
    "느린 조회 몇 개만 문제일 때. Fowler는 도메인이 CQRS에 맞지 않으면 리포팅 데이터베이스로 가장 무거운 조회만 떼어 내라고 권합니다. 인덱스나 읽기 복제본으로 충분한지도 먼저 봅니다.",
  ],
  cases: [
    {
      title: "eShopOnContainers 주문 서비스: 단순화한 CQRS",
      scenario:
        "Microsoft의 .NET 마이크로서비스 가이드는 eShopOnContainers의 주문 서비스를 한 데이터베이스에 논리 모델 둘을 둔 단순화한 CQRS로 설명합니다. 질의와 화면용 ViewModel을 명령, 도메인 모델, 트랜잭션에서 떼어 내 DDD 제약을 받지 않게 했고, 이벤트 소싱은 쓰지 않습니다. 가이드는 나누는 것이 모델이지 반드시 다른 데이터베이스는 아니라고 짚습니다.",
      sourceLabel: "Microsoft Learn: Applying simplified CQRS and DDD patterns in a microservice",
      sourceUrl:
        "https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/apply-simplified-microservice-cqrs-ddd-patterns",
    },
    {
      title: "Marten: 인라인, 비동기, 라이브 프로젝션",
      scenario:
        "Marten은 PostgreSQL 이벤트 저장소 위의 프로젝션을 세 방식으로 돌립니다. 인라인은 이벤트를 저장하는 같은 작업 단위 안에서, 비동기는 백그라운드 프로세스(async daemon)에서 최종 일관성으로, 라이브는 요청 때 이벤트를 읽어 메모리에서 만듭니다. 프로젝션 코드가 바뀌면 다시 만들어야 하고, IDaemon으로 필요할 때 재구축합니다.",
      sourceLabel: "Marten docs: Projections",
      sourceUrl: "https://martendb.io/events/projections/",
    },
  ],
  alternatives: [
    {
      name: "이벤트 소싱",
      slug: "event-sourcing",
      reason:
        "함께 씁니다. 이벤트 저장소가 쓰기 모델이자 원본이 되고, 읽기 모델은 같은 이벤트를 재생해 만듭니다. 읽기 모델을 고치면 이벤트를 처음부터 다시 재생해 새로 만들 수 있습니다.",
    },
    {
      name: "읽기 복제본",
      slug: "read-replica",
      reason:
        "복제본은 같은 스키마를 복사해 읽기를 나눕니다. CQRS의 읽기 모델은 조회에 맞춘 다른 스키마입니다. 읽기 부하만 문제라면 복제본이 더 단순합니다.",
    },
    {
      name: "트랜잭셔널 아웃박스",
      slug: "transactional-outbox",
      reason:
        "함께 씁니다. 저장소를 나누면 상태 변경과 이벤트를 원자적으로 남겨야 읽기 모델이 빠지지 않습니다. 이 항목의 order_events 테이블이 주문과 같은 트랜잭션에 쓰는 아웃박스입니다.",
    },
    {
      name: "변경 데이터 캡처",
      slug: "change-data-capture",
      reason:
        "쓰기 테이블의 변경을 로그에서 읽어 읽기 모델로 보내는 방법입니다. 데이터베이스 로그를 읽으므로 애플리케이션이 이벤트를 따로 쓰지 않아도 됩니다.",
    },
    {
      name: "멱등 컨슈머",
      slug: "idempotent-consumer",
      reason:
        "함께 씁니다. Azure 지침은 읽기 모델 쪽 컨슈머를 멱등하게 만들어 중복 전달을 견디라고 합니다. 이 항목의 프로젝션은 이미 있는 주문 행을 건너뛰고, 체크포인트를 같은 트랜잭션에서 옮깁니다.",
    },
  ],
};
