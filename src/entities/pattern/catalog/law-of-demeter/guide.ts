import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/law-of-demeter.tsv
// 실행 기록: research/verify/law-of-demeter (Go 1.26.0, ESLint 10.15.0, Apple M4 Pro 한 대;
// evidence/verify/law-of-demeter)
export const guide: PatternGuide = {
  origin:
    "Ian Holland가 1987년 가을 Northeastern 대학교에서 처음 제안한 객체 지향 설계의 스타일 규칙입니다. 그때 진행하던 Demeter 프로젝트에서 이름을 땄고, 최소 지식 원칙(Principle of Least Knowledge)이라고도 부릅니다. Karl Lieberherr의 페이지는 Lieberherr와 Holland의 1989년 IEEE Software 논문 Assuring Good Style for Object-Oriented Programs를 함께 듭니다.",
  whenToUse: [
    "여러 클라이언트가 같은 객체 구조를 따라 들어갈 때. Google의 Testing on the Toilet은 이런 클래스가 다른 객체들의 내부 구조에 의존해, 그중 하나가 바뀌면 깨질 수 있다고 씁니다. 이 항목의 기록에서 주소를 배송과 청구로 나누자, 체인으로 읽는 쪽은 클라이언트 파일 5개에서 컴파일 오류 9건이 났고 주문에만 묻는 쪽은 0건이었습니다.",
    "테스트마다 목이 목을 돌려주게 설정할 때. Mockito의 RETURNS_DEEP_STUBS 문서는 이 기능이 깨끗한 코드에는 거의 필요 없다고 경고합니다. 목이 목을 돌려주고 그 목이 또 목을 돌려줘야 하는 설정은 디미터 법칙 위반이나 값 객체를 목으로 만드는 안티패턴의 신호라고 적습니다.",
    "버그가 몰릴 클래스를 미리 가려내고 싶을 때. Guo 등은 Eclipse 하위 프로젝트 5개를 분석해, 디미터 법칙 위반 수가 버그 수와 강하게 상관하고 소프트웨어 품질의 이른 예측 지표였다고 보고합니다.",
  ],
  whenNotToUse: [
    "자기 자신을 돌려주는 빌더나 값을 이어 부를 때. Lieberherr의 정의에서 메서드 안에서 만든 객체는 가까운 대상입니다. 이 항목의 기록에서 점과 호출만 세는 ESLint 규칙은 쿼리 빌더 체인과 배열 메서드 체인에 3건을 보고했습니다.",
    "전달 메서드만 늘어날 때. Lieberherr의 페이지는 Mitch Wand가 꺼낸 논점으로, 이 법칙이 클래스 수준에서는 보조 메서드를 많이 두게 해 넓은 인터페이스로 이어진다고 적고, Fowler는 전달 메서드로 부푼 중개 객체도 나쁜 냄새라고 씁니다. 이 항목의 기록에서 Order와 Customer에 전달 메서드 17개가 생겼습니다. 리팩터링 카탈로그의 중개자 제거하기(Remove Middle Man)가 이때 쓰는 반대 방향입니다.",
    "객체가 정보를 건네는 것으로 잘 협력할 때. Fowler는 묻지 말고 시키기가 모든 질의 메서드를 없애려는 사람을 만드는 것을 봤다고 쓰고, 객체가 정보를 주며 효과적으로 협력할 때도 있다고 적습니다.",
  ],
  cases: [
    {
      title: "NASA JPL: Mars Pathfinder에서 법칙을 어긴 부분의 통합 비용",
      scenario:
        "JPL의 David E. Smyth는 Lieberherr에게 보낸 1997년 메일에, 1990년 무렵부터 디미터 법칙을 널리 썼고 Telemetry Delivery System, Flight System Testbed, Mars Pathfinder 비행 소프트웨어가 이를 많이 썼다고 적었습니다. Mars Pathfinder에서 법칙을 어긴 부분의 통합 비용은 적어도 한 자릿수 더 컸고, 통합 주기마다 그 비용을 다시 치렀다고 썼습니다.",
      sourceLabel: "Karl Lieberherr, Law of Demeter: Principle of Least Knowledge (Northeastern)",
      sourceUrl: "https://www.ccs.neu.edu/home/lieber/LoD.html",
    },
    {
      title: "Google Testing on the Toilet: 생성자에서 직접 필요한 것만 받기",
      scenario:
        "Emailer가 Server를 받아 EmailSystem과 그 안의 Sender까지 파고들면, 테스트마다 Server, EmailSystem, Sender를 모두 목으로 만들어야 하고 설정만 적어도 10줄이 듭니다. 2011년 에피소드 236은 Emailer가 Sender와 보내는 주소를 생성자에서 직접 받게 고쳐, Server와 EmailSystem에 대한 의존을 없앱니다.",
      sourceLabel:
        "Google Testing on the Toilet, Episode 236: Loose Coupling with Demeter (2011, copy hosted at Northeastern)",
      sourceUrl: "https://www.ccs.neu.edu/home/lieber/LoD/law_of_demeter_healthy_code-external.pdf",
    },
    {
      title: "Rails delegate: 전달 메서드를 한 줄로 선언하기",
      scenario:
        "Rails의 Active Support는 포함한 객체의 public 메서드를 자기 메서드처럼 노출하는 delegate 매크로를 줍니다. 가이드의 예에서 User는 delegate :name, to: :profile 한 줄로 user.profile.name 대신 user.name을 제공합니다.",
      sourceLabel: "Ruby on Rails Guides: Active Support Core Extensions, Method Delegation",
      sourceUrl:
        "https://guides.rubyonrails.org/active_support_core_extensions.html#method-delegation",
    },
  ],
  alternatives: [
    {
      name: "퍼사드",
      slug: "facade",
      reason:
        "함께 씁니다. GoF는 퍼사드가 클라이언트를 하위 시스템 구성 요소로부터 가려 클라이언트가 다루는 객체 수를 줄인다고 설명합니다. 객체 하나의 메서드 대신 하위 시스템 앞에 입구 하나를 둡니다.",
    },
    {
      name: "의존성 주입",
      slug: "dependency-injection",
      reason:
        "함께 씁니다. Testing on the Toilet은 디미터 법칙을 적용하는 한 방법으로 감싸는 객체를 건너뛰고 직접 필요한 의존만 생성자에서 받으라고 권합니다. 주입을 써도 Server처럼 감싸는 객체를 받으면 테스트에서 목 셋이 필요했다고 적습니다.",
    },
    {
      name: "묻지 말고 시키기",
      reason:
        "비교됩니다. 객체에서 데이터를 꺼내 처리하는 대신 객체에게 할 일을 시키라는 원칙입니다. Fowler는 이 원칙을 직접 쓰지 않고, 데이터와 동작을 한곳에 두려 하면 비슷한 결과가 난다고 적습니다.",
    },
  ],
};
