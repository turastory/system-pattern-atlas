import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/factory-method.tsv
// 실행 기록: research/verify/factory-method (Go 1.26.0, golangci-lint 2.15.0, Apple M4 Pro 한 대;
// evidence/verify/factory-method)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns: Elements of Reusable Object-Oriented Software가 생성 패턴의 하나로 정리했습니다. 의도는 객체를 만드는 인터페이스를 정의하되 어떤 클래스의 인스턴스를 만들지는 하위 클래스가 정하게 하는 것이고, 다른 이름은 Virtual Constructor입니다.",
  whenToUse: [
    "만들 객체의 클래스를 미리 정할 수 없을 때. GoF는 클래스가 만들 객체의 클래스를 예상할 수 없을 때와 그 결정을 하위 클래스에 맡기고 싶을 때를 적용 조건으로 듭니다. 이 항목의 기록에서 메일 공급자를 하나 더하자 직접 만드는 쪽은 서비스 파일 5개가 모두 바뀌었고, 팩토리 메서드를 둔 쪽은 서비스 파일 0개였습니다.",
    "만드는 방법이 바뀔 수 있을 때. 이 항목의 기록에서 필수 필드 Timeout을 더하자 직접 만드는 쪽은 코드 파일 7개(서비스 5개), 팩토리를 둔 쪽은 3개(서비스 0개)가 바뀌었습니다. Go 구조체 리터럴은 키를 붙인 필드를 빠뜨려도 컴파일되고, invoice.go 하나를 빠뜨린 상태는 go build를 통과했습니다.",
    "테스트에서 만들 객체를 바꿔 끼우고 싶을 때. 이 항목의 기록에서 직접 만드는 쪽은 서비스 테스트 5개가 모두 TCP 리스너를 열었습니다. 팩토리 메서드를 필드로 둔 쪽은 가짜 Mailer를 돌려주는 함수를 넣어, 리스너가 필요한 테스트가 6개 중 0개였습니다.",
  ],
  whenNotToUse: [
    "만들 타입이 하나뿐이고 바뀔 일이 없을 때. GoF는 특정 제품 하나를 만들려고 크리에이터를 상속해야 할 수 있다는 점을 잠재적 단점으로 듭니다. Effective Go는 인터페이스를 돌려주는 생성자를 타입이 인터페이스 구현만을 위해 있는 경우에 권합니다.",
    "호출마다 할당이 문제 되는 경로일 때. 이 항목의 기록에서 팩토리 함수를 바로 부르면 컴파일러가 인라인해 1.75 ns, 할당 0회였습니다. 필드에 둔 팩토리를 부르면 15.84 ns가 됐고 호출마다 48 B를 1회 할당했습니다.",
    "호출하는 쪽이 구체 타입의 고유한 동작을 써야 할 때. Effective Go는 인터페이스만 내보내면 그 값에 인터페이스에 적힌 것 외의 흥미로운 동작이 없다는 뜻이 분명해진다고 씁니다. 고유 메서드가 필요하면 구체 타입을 돌려줍니다.",
  ],
  cases: [
    {
      title: "Go hash: crc32.NewIEEE와 adler32.New",
      scenario:
        "두 생성자는 모두 hash.Hash32 인터페이스를 돌려줍니다. Effective Go는 CRC-32 대신 Adler-32를 쓰려면 생성자 호출만 바꾸면 되고, 나머지 코드는 알고리즘이 바뀐 것에 영향받지 않는다고 설명합니다.",
      sourceLabel: "Effective Go: Generality",
      sourceUrl: "https://go.dev/doc/effective_go#generality",
    },
    {
      title: "Go net/http: Transport.DialContext",
      scenario:
        "Transport는 암호화하지 않은 TCP 연결을 DialContext 필드의 함수로 만듭니다. 필드가 nil이면 net 패키지로 연결합니다. Go 문서가 팩토리 메서드라는 이름을 쓰지는 않고, 연결을 만드는 함수를 필드로 바꿔 끼우는 이 구조를 팩토리 메서드 형태로 본 것은 이 항목의 해석입니다.",
      sourceLabel: "Go standard library: net/http Transport",
      sourceUrl: "https://pkg.go.dev/net/http#Transport",
    },
    {
      title: "MacApp, ET++: 애플리케이션이 만드는 문서",
      scenario:
        "여러 문서를 다루는 프레임워크에서 Application은 새 문서를 만들 때는 알지만 어떤 Document 하위 클래스를 만들지는 모릅니다. 하위 클래스가 CreateDocument를 재정의해 자기 문서를 돌려주고, GoF는 이 문서 예를 MacApp과 ET++의 전형적인 쓰임으로 듭니다.",
      sourceLabel: "Design Patterns: Factory Method (Motivation, Known Uses)",
      sourceUrl: "https://people.csail.mit.edu/addy/pattern/pat3c.htm",
    },
  ],
  alternatives: [
    {
      name: "추상 팩토리",
      slug: "abstract-factory",
      reason:
        "비교됩니다. 팩토리 메서드는 제품 하나를 만드는 메서드를 하위 클래스나 함수로 바꾸고, 추상 팩토리는 서로 어울리는 제품 묶음을 만드는 객체를 바꿉니다. GoF는 추상 팩토리를 흔히 팩토리 메서드로 구현한다고 씁니다.",
    },
    {
      name: "템플릿 메서드",
      slug: "template-method",
      reason:
        "함께 씁니다. GoF는 팩토리 메서드가 보통 템플릿 메서드 안에서 불린다고 씁니다. 알고리즘의 뼈대는 상위에 두고, 만들 객체만 하위에서 정합니다.",
    },
    {
      name: "프로토타입",
      reason:
        "비교됩니다. GoF는 프로토타입이 크리에이터를 상속할 필요가 없는 대신 제품 쪽에 Initialize 같은 초기화 연산을 요구하는 경우가 많다고 씁니다.",
    },
  ],
};
