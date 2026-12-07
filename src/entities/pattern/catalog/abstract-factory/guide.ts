import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/abstract-factory.tsv
// 실행 기록: research/verify/abstract-factory (Go 1.26.0, check-jsonschema 0.40.0, Apple M4 Pro
// 한 대; evidence/verify/abstract-factory)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns: Elements of Reusable Object-Oriented Software가 생성 패턴의 하나로 정리했습니다. 의도는 서로 관련되거나 의존하는 객체 묶음을 구체 클래스를 밝히지 않고 만드는 인터페이스를 주는 것이고, 다른 이름은 Kit입니다.",
  whenToUse: [
    "함께 써야 하는 제품 묶음이 있고 그 제약을 지켜야 할 때. GoF가 드는 적용 조건입니다. 이 항목의 기록에서 블롭 저장소와 큐를 설정 하나씩으로 고르게 하자, 로컬 블롭 저장소와 공유 큐를 섞은 설정에서 작업 20개 중 10개가 실패했습니다. 제품군 하나를 고르는 쪽은 두 설정 모두 실패가 0개였습니다.",
    "시스템을 여러 제품군 중 하나로 구성해야 할 때. GoF는 구체 팩토리의 클래스가 애플리케이션에서 인스턴스를 만드는 한곳에만 나타나, 제품군 전체를 한 번에 바꾸기 쉽다고 씁니다. 이 항목의 lab에서 cloud와 local 제품군은 설정 값 family 하나로 바뀝니다.",
    "클라이언트가 구체 클래스 이름을 몰라야 할 때. GoF는 제품 클래스 이름이 구체 팩토리 구현 안에만 있고 클라이언트 코드에 나타나지 않는다고 씁니다. 이 항목의 lab에서 app 패키지는 BlobStore와 Queue 인터페이스만 씁니다.",
  ],
  whenNotToUse: [
    "제품 종류가 자주 늘어날 때. GoF는 새 종류의 제품을 지원하려면 팩토리 인터페이스를 넓혀야 하고, AbstractFactory 클래스와 모든 하위 클래스를 바꿔야 한다고 씁니다. 이 항목의 기록에서 StatusCache를 더하자 구체 팩토리 3개가 모두 바뀌었습니다.",
    "제품 사이에 맞춰야 할 제약이 없을 때. 이 항목의 기록에서 공유 블롭 저장소와 로컬 큐를 섞은 설정은 작업 20개를 모두 처리했습니다. 이런 제품을 팩토리로 묶으면 고를 수 있는 조합이 제품군 수로 줄어듭니다.",
    "조금씩 다른 제품군이 많을 때. GoF는 제품마다 팩토리 메서드를 두는 구현이 제품군이 조금만 달라도 제품군마다 새 구체 팩토리를 요구한다고 씁니다. 제품군이 많으면 구체 팩토리를 프로토타입으로 구현하는 길을 함께 듭니다.",
  ],
  cases: [
    {
      title: "Go database/sql: 드라이버",
      scenario:
        "드라이버는 sql.Register로 이름을 붙여 등록합니다. driver.Driver의 Open은 Conn을 돌려주고, Conn은 Prepare로 Stmt를, Begin으로 Tx를 돌려줍니다. Go 문서가 추상 팩토리라는 이름을 쓰지는 않고, 드라이버마다 연결과 그 연결이 만드는 문장, 트랜잭션이 한 묶음으로 정해지는 이 구조를 추상 팩토리로 본 것은 이 항목의 해석입니다.",
      sourceLabel: "Go standard library: database/sql/driver",
      sourceUrl: "https://pkg.go.dev/database/sql/driver",
    },
    {
      title: "ET++: 윈도 시스템마다 다른 자원",
      scenario:
        "ET++는 X Window와 SunView 같은 윈도 시스템 사이의 이식성을 위해 WindowSystem 추상 클래스를 둡니다. MakeWindow, MakeFont, MakeColor 같은 연산이 윈도 시스템 자원을 만들고, 실행할 때 구체 WindowSystem 하위 클래스의 인스턴스 하나가 구체 자원 객체를 만듭니다.",
      sourceLabel: "Design Patterns: Abstract Factory (Known Uses)",
      sourceUrl: "https://www.informit.com/articles/article.aspx?p=1398599",
    },
    {
      title: "InterViews: WidgetKit과 DialogKit",
      scenario:
        "InterViews는 추상 팩토리 클래스에 Kit 접미사를 붙입니다. WidgetKit과 DialogKit은 룩앤필에 맞는 UI 객체를 만들고, LayoutKit은 원하는 레이아웃에 따라 다른 구성 객체를 만듭니다.",
      sourceLabel: "Design Patterns: Abstract Factory (Known Uses)",
      sourceUrl: "https://www.informit.com/articles/article.aspx?p=1398599",
    },
  ],
  alternatives: [
    {
      name: "팩토리 메서드",
      slug: "factory-method",
      reason:
        "비교됩니다. 팩토리 메서드는 제품 하나를 만드는 메서드를 하위에서 바꾸고, 추상 팩토리는 제품 묶음을 만드는 팩토리 객체를 바꿉니다. GoF는 구체 팩토리가 제품마다 팩토리 메서드를 두는 것을 가장 흔한 구현으로 듭니다.",
    },
    {
      name: "빌더",
      slug: "builder",
      reason:
        "비교됩니다. 추상 팩토리는 어울리는 객체 묶음을 만들고 제품을 바로 돌려주며, 빌더는 복잡한 객체 하나를 단계별로 만들고 마지막 단계에서 돌려줍니다.",
    },
    {
      name: "싱글턴",
      slug: "singleton",
      reason:
        "함께 씁니다. GoF는 애플리케이션에 구체 팩토리 인스턴스가 보통 제품군마다 하나면 되므로 흔히 싱글턴으로 구현한다고 씁니다.",
    },
  ],
};
