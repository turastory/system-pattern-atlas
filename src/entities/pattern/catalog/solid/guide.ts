import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/solid.tsv
// 실행 기록: research/verify/solid (Go 1.26, golangci-lint 2.15.0; evidence/verify/solid)
export const guide: PatternGuide = {
  origin:
    "Robert C. Martin이 1996년 C++ Report의 Engineering Notebook 칼럼에서 개방 폐쇄(1월), 리스코프 치환(3월), 의존성 역전(5월), 인터페이스 분리 원칙을 차례로 다뤘습니다. Martin은 개방 폐쇄 원칙을 Bertrand Meyer가 1988년에 만든 원칙으로 소개하고, 리스코프 치환 칼럼에서는 Barbara Liskov의 1988년 글을 인용합니다. 단일 책임 원칙은 2002년 책 Agile Software Development, Principles, Patterns, and Practices에서 다뤘고, Tom DeMarco와 Meilir Page-Jones가 응집도(cohesion)라는 이름으로 설명한 원칙이라고 적습니다.",
  whenToUse: [
    "한 모듈이 서로 다른 이유로 자꾸 바뀔 때. Martin은 책임을 변경의 이유로 정의합니다. 이 항목의 기록에서 CSV 형식만 바꿔도 계산과 보고서를 합친 패키지는 테스트 4개를 모두 다시 돌렸고, 나눈 패키지는 2개만 다시 돌렸습니다.",
    "같은 종류의 변형이 계속 늘어날 때. 개방 폐쇄 원칙은 동작하던 코드를 고치지 않고 새 코드를 더해 동작을 넓히라고 합니다. 이 항목의 기록에서 TSV 형식을 더할 때 switch 쪽은 기존 export.go를 고쳤고, 등록 쪽은 기존 파일을 하나도 고치지 않았습니다.",
    "한 인터페이스를 여러 구현이 나눠 쓸 때. 리스코프 치환 원칙을 어긴 함수는 모든 파생 클래스를 알아야 한다고 Martin은 설명합니다. 이 항목의 기록에서 공유 계약 테스트는 컴파일을 통과한 BoundedStore의 위반을 잡았습니다.",
    "정책 코드를 인프라 없이 테스트하고 재사용해야 할 때. 의존성 역전 원칙은 상위 정책과 하위 세부가 모두 추상에 의존하게 합니다. 이 항목의 기록에서 Notifier를 소유한 청구 정책은 의존 패키지가 164개에서 60개로 줄었고 메일 서버 없이 테스트를 통과했습니다.",
  ],
  whenNotToUse: [
    "아직 오지 않은 변경에 대비해 추상을 미리 만들 때. Martin은 의미 있는 프로그램은 100% 닫힐 수 없으니 어떤 변경에 닫을지 경험으로 골라야 한다고 적습니다. Martin Fowler는 앞으로의 유연성을 위해 미리 넣는 추상화도 YAGNI가 하지 말라는 대상이라고 적습니다.",
    "우연히 같은 코드를 원칙 때문에 하나로 묶을 때. Microsoft는 우연히 반복되는 동작까지 묶지 말라며 잘못된 추상에 결합하는 것보다 중복이 낫다고 적습니다. Martin도 2009년 글에서 SOLID 원칙은 규칙도 법칙도 아니라고 적습니다.",
    "타입 검사를 통과했으니 바꿔 끼울 수 있다고 볼 때. Liskov와 Wing은 타입 검사가 프로그램이 맞다는 것의 작은 부분만 잡는다고 지적합니다. 대체 가능성은 메서드 목록이 아니라 동작으로 확인합니다.",
  ],
  cases: [
    {
      title: "Go io: 메서드 하나짜리 Reader와 Writer",
      scenario:
        "Go의 io 패키지에서 Reader는 Read 하나를, Writer는 Write 하나를 감싼 인터페이스입니다. 둘이 다 필요한 곳은 둘을 묶은 ReadWriter를 따로 받습니다. 읽기만 하는 함수는 Reader만 받으므로 테스트 대역도 Read 하나만 구현합니다.",
      sourceLabel: "Go Packages: io",
      sourceUrl: "https://pkg.go.dev/io",
    },
    {
      title: "Java Collection: 선택 연산과 UnsupportedOperationException",
      scenario:
        "Java의 Collection 인터페이스에서 일부 메서드는 선택 연산이라, 지원하지 않는 구현은 UnsupportedOperationException을 던지도록 정의합니다. Collections.unmodifiableList가 돌려주는 수정 불가 뷰는 모든 mutator가 이 예외를 던지도록 명시됩니다. 타입만 보고는 add가 동작할지 알 수 없다는 것이 이 항목의 해석입니다.",
      sourceLabel: "Java SE 21 API: Collection",
      sourceUrl:
        "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collection.html",
    },
    {
      title: "Microsoft .NET 아키텍처 지침: 의존성 역전과 단일 책임",
      scenario:
        "Microsoft의 ASP.NET Core 아키텍처 지침은 컴파일 시점 의존이 실행 흐름을 따라가면 A가 B에, B가 C에 의존하지만, A가 B가 구현하는 추상을 부르게 하면 B가 A가 정한 인터페이스에 의존하게 된다고 설명합니다. 의존성 주입은 이 원칙을 따르기 때문에 가능하다고 적고, 단일 책임 원칙도 아키텍처 원칙으로 다룹니다.",
      sourceLabel: "Microsoft Learn: Architectural principles",
      sourceUrl:
        "https://learn.microsoft.com/en-us/dotnet/architecture/modern-web-apps-azure/architectural-principles",
    },
    {
      title: "C stdio: getchar와 putchar의 장치 독립성",
      scenario:
        "Martin은 의존성 역전 칼럼에서 getchar와 putchar로 쓴 Copy 함수가 자신이 제어하는 장치 세부가 아니라 stdio.h에 선언된 추상에 의존한다고 설명합니다. 실제로 불리는 입출력 드라이버도 같은 추상에 의존하므로, stdio.h의 장치 독립성을 의존성 역전의 예로 듭니다.",
      sourceLabel: "Robert C. Martin: The Dependency Inversion Principle (C++ Report, 1996)",
      sourceUrl: "https://cs.utexas.edu/~downing/papers/DIP-1996.pdf",
    },
  ],
  alternatives: [
    {
      name: "의존성 주입",
      slug: "dependency-injection",
      reason:
        "의존성 역전 원칙(D)과 의존성 주입 기법을 자주 혼동합니다. 역전은 의존의 방향을, 주입은 구현을 넘기는 방법을 말하며, Microsoft는 주입이 역전 원칙을 따르기 때문에 가능하다고 설명합니다.",
    },
    {
      name: "클린 아키텍처",
      slug: "clean-architecture",
      reason: "바깥에서 안쪽으로만 향하는 의존 규칙은 의존성 역전 원칙에 기댑니다.",
    },
    {
      name: "전략",
      slug: "strategy",
      reason:
        "함께 씁니다. 인터페이스 뒤의 구현을 이름으로 고르는 전략은 개방 폐쇄 원칙을 지키는 흔한 모양입니다.",
    },
    {
      name: "YAGNI",
      slug: "yagni",
      reason:
        "확장 지점을 미리 열어 두는 설계는 당장 필요 없는 추상화를 만들지 말라는 원칙과 부딪힙니다.",
    },
  ],
};
