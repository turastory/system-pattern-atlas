import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/event-sourcing.tsv
// 실행 기록: research/verify/event-sourcing (PostgreSQL 17.12, Go 1.26;
// evidence/verify/event-sourcing)
export const guide: PatternGuide = {
  whenToUse: [
    "변경의 이력과 이유가 데이터 자체여야 할 때. Azure 설계 지침은 데이터에 의도, 목적, 이유를 남기고 싶을 때 이 패턴을 쓰라고 하고, 고객 변경을 이사, 계좌 해지 같은 이벤트 종류로 남기는 예를 듭니다. 현재 상태만 저장하는 CRUD는 감사 로그를 따로 두지 않으면 이력을 잃습니다.",
    "과거 시점의 상태를 다시 계산해야 할 때. Fowler는 상태를 버리고 이벤트로 다시 만드는 일과 임의 시점의 상태를 구하는 일을 이 패턴의 장점으로 듭니다. 이 항목의 기록에서 같은 스트림을 10:30, 11:30, 12:30 기준으로 재생하자 잔액이 100,000원, 70,000원, 75,000원으로 나왔습니다.",
    "같은 엔티티에 쓰기가 몰리고 충돌을 드러내야 할 때. 이벤트 저장소는 추가만 하므로 제자리 갱신의 행 잠금 경합을 피하고, 읽은 뒤 스트림이 바뀌었으면 추가를 거절합니다. 이 항목의 기록에서 8개 쓰기가 한 스트림에 250건씩 추가하자 버전 2,000개가 겹치거나 빠지지 않았습니다.",
    "같은 이벤트로 여러 읽기 모델을 만들어야 할 때. Azure 지침은 요구가 바뀌면 구체화한 뷰의 형식을 바꾸거나, CQRS의 읽기 모델을 맞춰야 할 때 이 패턴이 유연하다고 설명합니다. 이벤트를 처음부터 다시 재생하면 새 뷰를 만들 수 있습니다.",
  ],
  whenNotToUse: [
    "현재 상태만 읽고 쓰는 단순한 CRUD일 때. Azure 지침은 감사, 재생, 과거 상태 복원이 필요 없는 CRUD에는 이벤트 저장소의 운영 부담이 맞지 않는다고 설명합니다. 대부분의 시스템에는 전통적인 데이터 관리로 충분하고, 이 패턴으로 옮기거나 되돌리는 비용이 크다고 경고합니다.",
    "쓰기 직후 조회 화면이 바로 맞아야 할 때. 이벤트를 재생해 만드는 뷰와 프로젝션은 최종 일관성만 보장합니다. Azure 지침은 실시간으로 일관된 뷰가 필요한 시스템에는 맞지 않을 수 있다고 설명합니다.",
    "지워야 할 개인 데이터를 이벤트에 그대로 담을 때. 추가만 하는 저장소는 잊힐 권리 같은 삭제 요구와 부딪힙니다. Azure 지침은 개인 데이터를 이벤트 저장소 밖에 두고 식별자로 참조하거나, 대상별 키로 암호화한 뒤 키를 지우는 crypto-shredding을 안내합니다.",
    "수명이 짧은 시스템이거나 팀이 이벤트 기반 설계에 익숙하지 않을 때. Azure 지침은 프로토타입과 MVP에서는 이벤트 설계, 스키마 진화, 프로젝션에 들인 비용을 돌려받기 어렵다고 설명합니다. 경험 없이 도입하면 되돌리기 비싼 안티패턴의 위험이 커진다고 덧붙입니다.",
  ],
  cases: [
    {
      title: "LMAX: 메모리 안의 비즈니스 로직과 입력 이벤트 재생",
      scenario:
        "LMAX의 비즈니스 로직 프로세서는 데이터베이스 없이 메모리에서만 동작하고, 입력 이벤트 스트림을 내구성 있는 저장소에 남겨 재생으로 현재 상태를 다시 만듭니다. 활동이 적은 밤마다 스냅숏을 뜨고, 다시 시작할 때는 최근 스냅숏을 읽은 뒤 하루치 저널을 재생합니다.",
      sourceLabel: "Martin Fowler: The LMAX Architecture (2011)",
      sourceUrl: "https://martinfowler.com/articles/lmax.html",
    },
    {
      title: "KurrentDB(EventStoreDB): 예상 리비전을 단 추가",
      scenario:
        "KurrentDB 클라이언트는 스트림에 이벤트를 추가할 때 예상 상태를 any, no_stream, stream_exists, 특정 리비전 가운데 하나로 넘깁니다. 스트림이 그 상태가 아니면 예외가 나고, 문서의 예에서 같은 리비전을 읽은 두 쓰기 중 주문 취소가 동시성 충돌로 실패합니다. 같은 이벤트 ID를 짧은 간격으로 다시 추가하면 하나만 저장합니다.",
      sourceLabel: "Kurrent docs: Appending events (Node.js client v1.3)",
      sourceUrl: "https://docs.kurrent.io/clients/node/v1.3/appending-events",
    },
    {
      title: "Marten: PostgreSQL 이벤트 저장소의 업캐스팅",
      scenario:
        "Marten은 PostgreSQL을 이벤트 저장소로 쓰는 .NET 라이브러리입니다. 저장한 이벤트는 값이 틀렸어도 고치지 않고 보상 이벤트로 바로잡으라고 권합니다. 이벤트 형식이 바뀌면 업캐스터가 읽을 때마다 옛 JSON을 새 형식으로 바꾸고, 저장된 행은 그대로라서 그 행이 남아 있는 동안 업캐스터도 계속 돌아갑니다.",
      sourceLabel: "Marten docs: Events Versioning",
      sourceUrl: "https://martendb.io/events/versioning.html",
    },
  ],
  alternatives: [
    {
      name: "CQRS",
      slug: "cqrs",
      reason:
        "함께 씁니다. 이벤트 저장소를 쓰기 모델로 두고, 같은 이벤트로 조회에 맞춘 읽기 모델을 따로 만듭니다. 이벤트 저장소는 스트림 ID로만 읽기 좋아서 여러 스트림에 걸친 조회는 읽기 모델이 맡습니다.",
    },
    {
      name: "변경 데이터 캡처",
      slug: "change-data-capture",
      reason:
        "둘 다 변경 이벤트의 흐름을 만듭니다. CDC는 현재 상태 테이블의 변경을 로그에서 뽑으므로 기존 CRUD 모델을 그대로 둡니다. 이벤트 소싱은 이벤트가 원본이고 테이블은 이벤트에서 만든 결과입니다.",
    },
    {
      name: "트랜잭셔널 아웃박스",
      slug: "transactional-outbox",
      reason:
        "현재 상태를 유지하면서 변경 메시지를 같은 트랜잭션에 남기는 방법입니다. 이벤트 소싱에서는 이벤트를 저장하는 일이 곧 상태 변경이라 구독자가 이벤트 저장소를 읽으면 됩니다.",
    },
    {
      name: "낙관적 잠금",
      slug: "optimistic-locking",
      reason:
        "이벤트 소싱의 예상 버전 확인은 스트림 단위의 낙관적 잠금입니다. 읽은 버전이 그사이 바뀌었으면 추가를 거절하고, 쓰는 쪽이 다시 읽고 판단합니다.",
    },
    {
      name: "멱등 컨슈머",
      slug: "idempotent-consumer",
      reason:
        "함께 씁니다. 이벤트는 보통 최소 한 번 전달되므로 프로젝션과 핸들러는 같은 이벤트를 두 번 받아도 결과가 같아야 합니다. Azure 지침은 컨슈머마다 마지막으로 처리한 순번을 기록해 중복을 건너뛰라고 안내합니다.",
    },
  ],
};
