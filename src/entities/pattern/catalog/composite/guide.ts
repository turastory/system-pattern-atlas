import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/composite.tsv
// 실행 기록: research/verify/composite (Go 1.26.0, tsc 6.0.3, Node v24.21.0, golangci-lint 2.15.0,
// Apple M4 Pro 한 대; evidence/verify/composite)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns: Elements of Reusable Object-Oriented Software가 구조 패턴의 하나로 정리했습니다. 의도는 객체를 트리 구조로 엮어 부분과 전체의 계층을 표현하고, 클라이언트가 개별 객체와 객체의 묶음을 같은 방식으로 다루게 하는 것입니다.",
  whenToUse: [
    "단일 객체와 묶음을 같은 방식으로 다뤄야 할 때. GoF는 이 패턴이 클래스마다 분기하는 함수를 쓰지 않게 해 클라이언트를 단순하게 만든다고 씁니다. 이 항목의 Go lab에서 연산 4개에 있던 type switch 4곳이 컴포지트에서는 0곳이었습니다.",
    "노드 종류가 연산보다 자주 늘어날 때. 이 항목의 기록에서 기프트 카드 종류를 더하자 컴포지트는 새 파일 하나만 생기고 기존 선언은 바뀌지 않았습니다. 분기 쪽은 컴파일 오류 없이 연산 4개 중 3개가 틀린 값을 냈고, 연산 함수 4개를 모두 고쳐야 했습니다.",
    "묶음 안에 묶음이 다시 들어가는 재귀 구조일 때. GoF의 예에서 그림(Picture)은 다른 그림을 담을 수 있고, Smalltalk MVC의 View와 자산을 모은 포트폴리오를 알려진 사용 예로 듭니다.",
  ],
  whenNotToUse: [
    "노드 종류보다 연산이 자주 늘어날 때. 이 항목의 기록에서 Names 연산을 더하자 컴포지트는 인터페이스와 기존 타입 3개를 모두 고쳤고, 분기 쪽은 새 함수 하나만 더했습니다. GoF는 이렇게 흩어지는 연산을 Visitor 패턴이 한곳에 모은다고 적습니다.",
    "묶음에 넣을 수 있는 것을 타입으로 제한해야 할 때. GoF는 새 구성 요소를 쉽게 더할 수 있는 만큼 묶음의 구성 요소를 제한하기 어렵고, 타입 시스템 대신 실행 중 검사에 기대야 한다고 씁니다.",
    "트리가 아주 깊을 수 있는데 연산을 재귀로만 짤 때. 이 항목의 기록에서 Node v24.21.0은 기본 스택 크기로 1만 단계 남짓 중첩에서 RangeError를 던졌습니다. 배열을 스택으로 쓰는 반복문은 1,000,000단계도 걸었습니다.",
  ],
  cases: [
    {
      title: "Go: go/ast의 Node와 Inspect",
      scenario:
        "Go 표준 라이브러리 go/ast에서는 모든 구문 트리 노드 타입이 Pos와 End를 가진 Node 인터페이스를 구현합니다. ast.Inspect는 어떤 노드를 받든 깊이 우선으로 함수를 부르고, 함수가 true를 돌려주면 그 노드의 nil이 아닌 자식마다 재귀로 내려갑니다.",
      sourceLabel: "Go package documentation: go/ast",
      sourceUrl: "https://pkg.go.dev/go/ast",
    },
    {
      title: "브라우저 DOM: Node.appendChild",
      scenario:
        "DOM은 자식을 붙이는 appendChild를 모든 Node에 둡니다. 부모가 Document, DocumentFragment, Element가 아니면, 예를 들어 텍스트 노드에 자식을 붙이면 HierarchyRequestError DOMException을 던집니다. 자식 관리 연산을 공통 인터페이스에 두고 잎에서는 실행 중에 실패하게 한 투명성 쪽 설계입니다.",
      sourceLabel: "MDN: Node.appendChild()",
      sourceUrl: "https://developer.mozilla.org/en-US/docs/Web/API/Node/appendChild",
    },
    {
      title: "Java AWT: Container extends Component",
      scenario:
        "Java AWT의 Container는 Component를 상속하고, 다른 AWT 컴포넌트를 담는 컴포넌트입니다. 담긴 컴포넌트는 목록으로 관리되고, 목록의 순서가 컨테이너 안에서 앞뒤로 쌓이는 순서를 정합니다.",
      sourceLabel: "Java SE 21 API: java.awt.Container",
      sourceUrl:
        "https://docs.oracle.com/en/java/javase/21/docs/api/java.desktop/java/awt/Container.html",
    },
  ],
  alternatives: [
    {
      name: "데코레이터",
      slug: "decorator",
      reason:
        "비교됩니다. GoF는 데코레이터를 자식이 하나뿐인 컴포지트로 볼 수 있지만, 데코레이터는 책임을 더하려는 것이고 객체를 모으려는 것이 아니라고 구분합니다.",
    },
    {
      name: "빌더",
      slug: "builder",
      reason: "함께 씁니다. GoF는 빌더가 만드는 객체가 컴포지트인 경우가 많다고 적습니다.",
    },
    {
      name: "커맨드",
      slug: "command",
      reason:
        "함께 씁니다. GoF는 여러 커맨드를 MacroCommand 컴포지트로 묶어 차례로 실행하는 방법을 커맨드 패턴이 설명한다고 적습니다.",
    },
    {
      name: "책임 연쇄",
      slug: "chain-of-responsibility",
      reason:
        "함께 씁니다. GoF는 자식에서 부모로 가는 링크를 책임 연쇄의 다음 처리자로 쓰는 경우가 많다고 적습니다.",
    },
  ],
};
