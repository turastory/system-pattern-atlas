import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/bounded-context.tsv
// 실행 기록: research/verify/bounded-context (TypeScript 6.0.3 컴파일러, 한 머신;
// evidence/verify/bounded-context)
export const guide: PatternGuide = {
  whenToUse: [
    "같은 단어를 팀마다 다른 뜻으로 쓸 때. Fowler는 Customer와 Product 같은 다의어에서 혼란이 되풀이되고, 이런 차이는 대화에서는 넘어가도 코드에서는 넘어갈 수 없다고 씁니다. 단어의 뜻이 갈리는 곳이 경계 후보입니다.",
    "한 팀의 변경이 다른 팀의 코드를 자주 깨뜨릴 때. 모델이 문맥마다 따로면 변경이 그 문맥과 번역 계층 안에 머뭅니다. 이 항목의 기록에서 배송 팀의 같은 변경이 공유 모델에서는 청구 쪽에 오류 5개를 냈고, 문맥별 모델에서는 0개였습니다.",
    "서비스나 모듈의 경계를 정해야 할 때. Microsoft는 서비스 하나가 바운디드 컨텍스트 안의 비즈니스 기능 하나를 맡게 하고, 도메인 분석으로 바운디드 컨텍스트를 먼저 찾은 뒤 서비스를 정하라고 설명합니다.",
  ],
  whenNotToUse: [
    "한 팀이 한 모델을 일관되게 유지할 수 있을 때. Fowler는 모델이 효과적이려면 하나로 통합돼 있어야 하고, 도메인이 커질수록 통합 모델을 만들기 어려워진다고 씁니다. Evans도 여러 모델이 생기는 곳으로 큰 프로젝트를 듭니다. 나누면 모델과 번역을 따로 관리해야 합니다. 이 항목의 기록에서 문맥별 모델은 필드 선언이 11개에서 18개로 늘고 번역 파일 2개 29줄이 생겼습니다.",
    "기술 계층을 기준으로 나누려 할 때. Microsoft는 데이터 접근이나 메시징 같은 수평 계층이 아니라 비즈니스 기능을 기준으로 나누라고 합니다. Lewis와 Fowler도 기술 계층별로 팀을 나누면 간단한 변경도 여러 팀에 걸친 프로젝트가 된다고 씁니다.",
    "두 팀이 같은 개념을 늘 함께 바꿀 때. 번역 계층을 두면 같은 변경을 두 모델과 번역에 세 번 하게 됩니다. Evans는 이럴 때 두 팀이 합의한 작은 부분만 공유 커널로 함께 쓰고, 상의 없이 바꾸지 않는 관계를 제시합니다.",
  ],
  cases: [
    {
      title: "Microsoft 드론 배송 예시: 드론의 두 모델",
      scenario:
        "드론 정비와 예측 분석 하위 시스템은 정비 이력, 비행 거리, 모델 번호 같은 물리적 특성이 필요하지만, 배송 일정은 드론이 비었는지와 도착 예정 시각만 알면 됩니다. Microsoft는 두 하위 시스템에 모델 하나를 쓰면 여러 팀의 변경을 모두 만족시켜야 해 진화하기 어려우므로, 같은 드론을 문맥마다 다른 모델로 표현하라고 설명합니다.",
      sourceLabel:
        "Microsoft Azure Architecture Center: Use domain analysis to model microservices",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/microservices/model/domain-analysis",
    },
    {
      title: "Fowler의 전력 회사: meter의 세 가지 뜻",
      scenario:
        "Fowler가 일한 전력 회사에서 meter는 부서마다 송전망과 장소의 연결, 송전망과 고객의 연결, 고장 나면 바꾸는 물리적 계량기를 뜻했습니다. 대화에서는 넘어가던 차이가 시스템에서는 문제가 됐고, 그는 이를 바운디드 컨텍스트가 필요한 예로 듭니다.",
      sourceLabel: "Martin Fowler: BoundedContext, 2014",
      sourceUrl: "https://martinfowler.com/bliki/BoundedContext.html",
    },
    {
      title: "Shopify: 실제 개념 단위의 컴포넌트와 경계 검사",
      scenario:
        "Shopify는 모델, 뷰, 컨트롤러 같은 소프트웨어 개념으로 짜인 코드를 주문, 배송, 재고, 청구 같은 실제 개념의 컴포넌트로 다시 나눴습니다. CI에서 호출 그래프를 만들어, 명시적으로 공개한 것이 아닌 컴포넌트 간 호출과 연관을 위반으로 잡았습니다.",
      sourceLabel: "Shopify Engineering: Deconstructing the Monolith, 2019",
      sourceUrl:
        "https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity",
    },
  ],
  alternatives: [
    {
      name: "마이크로서비스",
      slug: "microservices",
      reason:
        "함께 씁니다. 서비스 경계를 바운디드 컨텍스트에 맞춰야 서비스끼리 모델이 얽히지 않습니다. 바운디드 컨텍스트는 서비스로 나누지 않은 모놀리스 안에서도 씁니다.",
    },
    {
      name: "부패 방지 계층",
      slug: "anti-corruption-layer",
      reason:
        "함께 씁니다. 다른 컨텍스트나 레거시 시스템과 만나는 경계에 번역 계층을 둬 그쪽 모델이 내 모델로 새어 들어오지 않게 합니다.",
    },
    {
      name: "공유 데이터베이스",
      slug: "shared-database",
      reason:
        "문맥마다 자기 데이터를 소유하게 하면 다른 팀이 테이블을 직접 읽고 쓰지 않습니다. Evans도 경계를 코드베이스와 DB 스키마로 그으라고 합니다.",
    },
    {
      name: "콘웨이의 법칙",
      slug: "conways-law",
      reason:
        "함께 봅니다. Evans는 경계를 팀 조직으로도 정하라고 하고, Microsoft는 도메인 분석으로 경계를 정한 뒤 팀 소유를 그에 맞추라고 합니다.",
    },
  ],
};
