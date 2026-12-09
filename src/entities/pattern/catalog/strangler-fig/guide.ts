import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/strangler-fig.tsv
// 실행 기록: research/verify/strangler-fig (nginx 1.30.8 퍼사드, Go 시스템 둘, PostgreSQL 17.12,
// 한 머신의 Docker; evidence/verify/strangler-fig)
export const guide: PatternGuide = {
  origin:
    "Martin Fowler가 2001년 퀸즐랜드 열대우림에서 본 스트랭글러 무화과에서 따온 이름입니다. 이 무화과는 숙주 나무에서 양분을 얻으며 땅까지 자라고, 숙주는 죽고 무화과만 그 모양으로 남을 수 있습니다. 처음 글의 제목은 Strangler Application이었습니다.",
  whenToUse: [
    "큰 시스템을 오래 걸려 바꿔야 하고 그동안 옛 시스템이 계속 돌아야 할 때. Fowler는 큰 시스템을 한 번에 다시 써서 바꾸는 계획이 대부분 실패하는 것을 봤다고 씁니다. Microsoft는 큰 시스템이나 핵심 구성 요소를 바꾸는 일이 위험할 때 이 패턴을 쓰라고 합니다.",
    "클라이언트 앞에서 요청을 가로챌 수 있을 때. 퍼사드가 엔드포인트마다 옛 시스템과 새 시스템 중 하나로 요청을 보내고, 클라이언트는 같은 인터페이스를 씁니다. 이 항목의 기록에서 같은 요청 1,000건 중 새 시스템이 답한 비율이 단계마다 0%, 40%, 70%, 90%, 100%였고 실패는 0건이었습니다.",
    "옮긴 엔드포인트를 바로 되돌릴 수 있어야 할 때. 라우팅 설정 한 줄로 엔드포인트를 옛 시스템에 돌려보낼 수 있습니다. 이 항목의 기록에서 요청 2,000건이 흐르는 동안 nginx 설정을 되돌려 다시 읽게 하자 실패한 요청은 0건이었습니다.",
  ],
  whenNotToUse: [
    "요청을 가로챌 수 없거나 옛 시스템을 전혀 고칠 수 없을 때. Microsoft는 요청을 가로챌 수 없을 때, 옛 시스템의 코드도 데이터베이스 같은 다른 통합 지점도 바꿀 수 없을 때 이 패턴이 맞지 않을 수 있다고 적습니다.",
    "작은 시스템이라 통째로 바꾸기 쉽거나 옛 시스템을 빨리 없애야 할 때. 두 시스템과 퍼사드를 함께 운영하는 기간이 길어집니다. Fowler는 이 전환 아키텍처를 이전이 끝나면 없어질 코드라고 설명합니다.",
    "두 시스템이 같은 데이터를 쓰는데 각자의 쓰기 규칙을 맞출 방법이 없을 때. Microsoft는 두 시스템이 함께 쓰는 데이터 저장소를 어떻게 다룰지 정하라고 합니다. 이 항목의 기록에서 주문 쓰기를 새 시스템으로 옮기자 옛 시스템이 하던 order_count 갱신이 빠져, 주문 1,000건에 order_count 합이 800이 되었습니다.",
  ],
  cases: [
    {
      title: "Shopify: Shop 모델에서 설정 떼어 내기 (2020)",
      scenario:
        "Shopify는 거대한 Shop 모델의 locked_settings를 Capital 컴포넌트의 새 테이블로 옮겼습니다. 새 인터페이스를 정의해 호출자를 옮기고, 새 테이블을 만들어 두 곳에 트랜잭션으로 함께 쓰고, 백필 뒤 두 테이블을 비교했습니다. 읽기를 새 테이블로 바꾼 뒤 옛 쓰기와 컬럼을 지웠습니다.",
      sourceLabel: "Shopify Engineering: Refactoring Legacy Code with the Strangler Fig Pattern",
      sourceUrl: "https://shopify.engineering/refactoring-legacy-code-strangler-fig-pattern",
    },
    {
      title: "GitHub merge 재작성 (2015)",
      scenario:
        "GitHub은 merge 구현을 다시 쓰며 Scientist로 옛 코드와 새 코드를 운영에서 함께 돌렸고, 사용자는 늘 옛 코드의 결과를 받았습니다. 요청의 1%로 시작해 100%로 24시간 동안 불일치와 느린 경우가 없었습니다. 수천만 건의 merge 커밋을 확인한 뒤 새 구현으로 바꿨습니다.",
      sourceLabel: "GitHub Blog: Move Fast and Fix Things",
      sourceUrl: "https://blog.github.com/engineering/engineering-principles/move-fast/",
    },
    {
      title: "Azure: 공유 데이터베이스를 도메인별로 나누기",
      scenario:
        "새 서비스가 먼저 옛 데이터베이스의 자기 도메인 테이블을 그대로 씁니다. 다음으로 ETL로 새 데이터베이스에 옮기고 CDC로 동기화하며 두 쪽의 일관성을 확인한 뒤 전환합니다. 옛 데이터베이스의 도메인 객체와 동기화를 지우기 전까지는 되돌릴 수 있습니다.",
      sourceLabel: "Azure Architecture Center: Strangler Fig pattern",
      sourceUrl: "https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig",
    },
  ],
  alternatives: [
    {
      name: "확장 후 축소",
      slug: "expand-contract",
      reason:
        "둘 다 옛것과 새것을 함께 돌리며 옮깁니다. 확장 후 축소는 스키마나 인터페이스 단위, 스트랭글러는 시스템 단위입니다.",
    },
    {
      name: "다크 런치",
      slug: "dark-launch",
      reason:
        "함께 씁니다. 엔드포인트를 옮기기 전에 실제 읽기 요청의 사본을 새 시스템에 보내 답을 비교할 수 있습니다. 쓰기 요청은 사본을 보내면 데이터가 두 번 바뀝니다.",
    },
    {
      name: "이중 쓰기",
      slug: "dual-write",
      reason:
        "데이터 저장소를 옮기는 동안 두 저장소에 함께 씁니다. Shopify는 이 이중 쓰기를 트랜잭션으로 감싸고, 백필 뒤 두 테이블을 비교했습니다.",
    },
    {
      name: "리버스 프록시",
      slug: "reverse-proxy",
      reason:
        "스트랭글러의 퍼사드는 리버스 프록시입니다. 경로마다 옛 시스템과 새 시스템으로 요청을 나눕니다.",
    },
    {
      name: "부패 방지 계층",
      slug: "anti-corruption-layer",
      reason:
        "함께 씁니다. 이전 중에 새 시스템이 옛 시스템을 부르거나 그 반대일 때, 옛 모델이 새 시스템에 스며들지 않게 요청을 번역합니다.",
    },
  ],
};
