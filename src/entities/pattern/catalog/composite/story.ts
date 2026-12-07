import type { SceneId } from "@/entities/pattern/catalog/composite/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/composite.tsv
// 기록한 실행: research/verify/composite/run.sh (results.tsv, recordedRuns.ts)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "타입 분기",
        gloss:
          "값의 실제 타입을 검사해 처리를 나누는 코드입니다. Go의 type switch가 대표적인 모양입니다.",
      },
      {
        term: "gochecksumtype",
        gloss:
          "//sumtype:decl로 표시한 봉인된 인터페이스에 대한 type switch가 모든 구현 타입을 다루는지 검사하는 Go 린터입니다.",
      },
      {
        term: "컴포지트",
        gloss:
          "객체를 트리로 엮어 부분과 전체를 표현하고, 단일 객체와 묶음을 같은 인터페이스로 다루게 하는 구조 패턴입니다.",
      },
      {
        term: "잎",
        gloss: "자식이 없는 노드입니다. 요청을 받으면 직접 처리합니다.",
      },
      {
        term: "투명성과 안전성",
        gloss:
          "자식 관리 연산을 공통 인터페이스에 둘지(투명성), 묶음 타입에만 둘지(안전성)를 고르는 GoF의 절충입니다.",
      },
    ],
    chapters: [
      {
        keyword: "타입 분기",
        title: "연산마다 노드 종류를 분기하기",
        scene: "switches",
        body: [
          "장바구니에는 상품과 묶음 상품이 있고, 묶음 안에 다른 묶음이 들어갈 수 있습니다. 가장 단순한 구현은 가격, 무게, 개수, 출력 같은 연산마다 노드가 상품인지 묶음인지 검사하는 **타입 분기**를 두는 것입니다.",
          "이 항목의 Go lab은 연산 4개를 이렇게 만들었고, go/ast로 세자 type switch 4곳에 case 8개가 있었습니다. GoF는 이런 코드가 기본 객체와 컨테이너 객체를 다르게 다뤄야 해서 애플리케이션이 복잡해진다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "노드 종류에 대한 지식이 연산마다 흩어져 있습니다. 여기에 새 노드 종류가 생기면 어떻게 될까요?",
        },
      },
      {
        keyword: "새 노드 종류",
        title: "새 종류가 분기를 조용히 지나치는 문제",
        scene: "newKind",
        body: [
          "lab은 무게가 없는 기프트 카드(GiftCard) 타입을 더하고 연산 함수는 그대로 두었습니다. 컴파일 오류는 0개였습니다. 기프트 카드가 든 장바구니의 가격은 245,000원이어야 했지만 195,000원이 나왔고, 개수는 4개가 아니라 3개, 출력은 6줄이 아니라 5줄이었습니다. 무게만 맞았는데, 기프트 카드의 무게가 0이어서 우연히 맞은 것입니다.",
          "lab은 연산 함수 4개에 모두 case를 더해 고쳤고, 새 타입을 둔 파일까지 5개 파일이 바뀌었습니다. 분기를 유지한다면 린터로 빠진 case를 찾을 수 있습니다. 노드 인터페이스에 //sumtype:decl을 달고 **gochecksumtype**을 켜자, golangci-lint 2.15.0이 case가 빠진 type switch 4곳을 모두 보고했습니다.",
        ],
        note: {
          kind: "limit",
          text: "분기하는 쪽이 노드 종류를 모두 알아야 하는 것이 문제입니다. 그렇다면 노드가 스스로 연산에 답하게 하면 어떨까요?",
        },
      },
      {
        keyword: "컴포지트",
        title: "잎과 묶음이 같은 인터페이스로 답하기",
        scene: "composite",
        body: [
          "GoF는 **컴포지트**의 의도를 객체를 트리 구조로 엮어 부분과 전체의 계층을 표현하고, 클라이언트가 개별 객체와 객체의 묶음을 같은 방식으로 다루게 하는 것이라고 씁니다. 공통 인터페이스(Component)를 **잎**(Leaf)과 묶음(Composite)이 함께 구현합니다. 잎은 요청을 직접 처리하고, 묶음은 보통 자식에게 요청을 넘깁니다.",
          "lab의 컴포지트에서는 상품, 묶음, 기프트 카드가 모두 Item 인터페이스의 메서드 4개를 구현합니다. 기프트 카드를 더하자 새 파일 하나에 타입 하나와 메서드 4개가 생겼고, 기존 선언은 하나도 바뀌지 않았습니다. 기프트 카드에서 Render를 빼면 묶음에 넣는 자리에서 컴파일 오류 1개가 나고, 오류 메시지가 빠진 메서드 Render를 짚었습니다.",
        ],
        note: {
          kind: "cost",
          text: "대신 연산 하나가 모든 타입에 나뉘어 들어갑니다. 새 노드 종류 대신 새 연산을 더하면 어떻게 될까요?",
        },
      },
      {
        keyword: "연산 추가",
        title: "새 연산을 모든 타입에 더하기",
        scene: "newOp",
        body: [
          "lab은 잎의 이름을 모으는 Names 연산을 더했습니다. 분기 쪽은 새 함수 하나만 생기고 기존 함수는 하나도 바뀌지 않았습니다. 컴포지트 쪽은 Item 인터페이스와 기존 타입 3개(Product, Bundle, GiftCard)에 모두 메서드를 더해, 파일 4개가 바뀌었습니다.",
          "어느 쪽이 싼지는 노드 종류와 연산 중 무엇이 더 자주 늘어나는지에 달렸습니다. GoF는 연산이 잎과 묶음 클래스에 흩어지는 문제를 Visitor 패턴이 한곳에 모은다고 적습니다.",
        ],
        note: {
          kind: "cost",
          text: "연산이 자주 늘어나는 트리라면 컴포지트의 장점이 줄어듭니다. 남은 질문은 자식을 넣는 add 연산을 어느 인터페이스에 둘지입니다.",
        },
      },
      {
        keyword: "투명성과 안전성",
        title: "add를 어디에 선언할지 고르기",
        scene: "safety",
        body: [
          "GoF는 이것을 **투명성과 안전성**의 절충이라고 부릅니다. add를 공통 인터페이스에 두면 모든 노드를 같은 방식으로 다룰 수 있지만, 잎에 자식을 넣는 무의미한 호출이 가능해집니다. 묶음 클래스에만 두면 정적 타입 언어는 그런 호출을 컴파일에서 잡지만, 잎과 묶음의 인터페이스가 달라집니다. GoF는 투명성을 택하고, 잎의 add는 기본으로 실패(예를 들어 예외)하게 하라고 권합니다.",
          "TypeScript lab에서 상품에 add를 부르는 같은 실수를 두 방식으로 만들었습니다. 투명성 쪽은 tsc 6.0.3 오류가 0개였고, node로 실행하자 Error가 났습니다. 안전성 쪽은 tsc가 TS2339 오류로 컴파일을 멈췄습니다. 브라우저 DOM은 appendChild를 모든 Node에 두고, 부모가 Document, DocumentFragment, Element가 아니면 HierarchyRequestError를 던집니다.",
        ],
        note: {
          kind: "cost",
          text: "안전성을 고르면 노드가 묶음인지 확인해 바꾸는 코드가 다시 필요할 때가 있습니다. 트리가 아주 깊어지면 재귀로 짠 연산에는 어떤 일이 생길까요?",
        },
      },
      {
        keyword: "깊은 트리",
        title: "깊은 트리를 명시적 스택으로 걷기",
        scene: "deep",
        body: [
          "컴포지트의 연산은 보통 자식에게 같은 연산을 부르는 재귀입니다. 이 항목의 기록에서 Node v24.21.0은 기본 스택 크기로 묶음이 10,338단계 중첩된 장바구니까지 재귀로 가격을 셌고, 10,339단계에서 RangeError를 던졌습니다. 이 경계는 실행마다 한 단계 안팎으로 달라졌습니다. 같은 장바구니를 배열을 스택으로 쓰는 반복문으로 걸으면 1,000,000단계도 끝까지 셌습니다.",
          "Go lab은 100,000단계 중첩도 재귀로 셌습니다. 노드 하나당 시간은 재귀가 1.21 ns에서 2.83 ns, 명시적 스택이 6.68 ns에서 16.8 ns로 재귀가 더 빨랐습니다(go test -bench 6회 중앙값). Apple M4 Pro 한 대의 로컬 실행이므로 숫자는 환경마다 다릅니다. 명시적 스택은 호출 스택이 작은 런타임에서 깊이 제한을 피할 때 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Type switch",
        gloss:
          "Code that checks a value's concrete type and branches on it. Go's type switch is the usual form.",
      },
      {
        term: "gochecksumtype",
        gloss:
          "A Go linter that checks that every type switch over a sealed interface marked //sumtype:decl handles each implementing type.",
      },
      {
        term: "Composite",
        gloss:
          "A structural pattern that composes objects into trees to represent part-whole hierarchies, and lets clients treat single objects and compositions through the same interface.",
      },
      {
        term: "Leaf",
        gloss: "A node with no children. It handles a request directly.",
      },
      {
        term: "Transparency and safety",
        gloss:
          "The GoF trade-off over where to declare child-management operations: in the common interface (transparency) or only in the composite type (safety).",
      },
    ],
    chapters: [
      {
        keyword: "Type switch",
        title: "Branching on the node kind in every operation",
        scene: "switches",
        body: [
          "A cart holds products and bundles, and a bundle can hold other bundles. The simplest code gives each operation, such as price, weight, count and rendering, a **type switch** that checks whether a node is a product or a bundle.",
          "This entry's Go lab built four operations that way, and go/ast counted 4 type switches with 8 cases. GoF notes that such code must treat primitive and container objects differently, which makes the application more complex.",
        ],
        note: {
          kind: "limit",
          text: "Knowledge of the node kinds is spread across every operation. What happens when a new kind of node arrives?",
        },
      },
      {
        keyword: "New node kind",
        title: "A new kind slips past the switches",
        scene: "newKind",
        body: [
          "The lab added a gift card type (GiftCard) with no weight and left the operations alone. There were 0 compile errors. The cart with a gift card should have cost 245,000 won but came to 195,000; the count was 3 instead of 4, and the rendering had 5 lines instead of 6. Only the weight was right, and only because a gift card weighs 0.",
          "The lab fixed it by adding a case to all 4 operations, changing 5 files with the one that declares the new type. Code that keeps the switches can have a linter find the missing cases. With //sumtype:decl on the node interface and **gochecksumtype** turned on, golangci-lint 2.15.0 reported all 4 type switches that lacked the case.",
        ],
        note: {
          kind: "limit",
          text: "The code that branches has to know every node kind. What if each node answered the operation itself?",
        },
      },
      {
        keyword: "Composite",
        title: "Leaves and bundles answer through one interface",
        scene: "composite",
        body: [
          "GoF gives the intent of **Composite** as composing objects into tree structures to represent part-whole hierarchies, so that clients treat individual objects and compositions of objects uniformly. A **leaf** and a composite both implement the common interface (Component). A leaf handles a request directly; a composite usually forwards it to its children.",
          "In the lab's composite, products, bundles and gift cards all implement the 4 methods of an Item interface. Adding the gift card took one new file with one type and 4 methods, and changed no existing declaration. With Render left out of the gift card, the place that adds it to a bundle failed with 1 compile error, and the message named the missing method, Render.",
        ],
        note: {
          kind: "cost",
          text: "In exchange, each operation is split across every type. What happens when the new thing is an operation instead of a node kind?",
        },
      },
      {
        keyword: "New operation",
        title: "Adding an operation to every type",
        scene: "newOp",
        body: [
          "The lab added a Names operation that collects leaf names. The switch version gained one new function and changed none. The composite version added a method to the Item interface and to all 3 existing types (Product, Bundle, GiftCard), changing 4 files.",
          "Which side is cheaper depends on whether node kinds or operations grow more often. GoF notes that the Visitor pattern gathers operations that would otherwise be spread across the leaf and composite classes.",
        ],
        note: {
          kind: "cost",
          text: "For a tree that keeps gaining operations, Composite buys less. One question is left: which interface declares the add operation that inserts children?",
        },
      },
      {
        keyword: "Transparency and safety",
        title: "Choosing where add() is declared",
        scene: "safety",
        body: [
          "GoF calls this a trade-off between **transparency and safety**. Declaring add in the common interface lets clients treat every node uniformly, but allows meaningless calls such as adding children to a leaf. Declaring it only in the composite class lets a statically typed language catch such calls at compile time, but leaves and composites then have different interfaces. GoF favors transparency and recommends that a leaf's add fail by default, for example by raising an exception.",
          "The TypeScript lab made the same mistake, calling add on a product, both ways. On the transparent side tsc 6.0.3 reported 0 errors and node threw an Error at run time. On the safe side tsc stopped with TS2339. The browser DOM declares appendChild on every Node and throws HierarchyRequestError when the parent is not a Document, DocumentFragment or Element.",
        ],
        note: {
          kind: "cost",
          text: "Choosing safety sometimes brings back code that checks whether a node is a composite and converts it. And when the tree gets very deep, what happens to operations written as recursion?",
        },
      },
      {
        keyword: "Deep tree",
        title: "Walking a deep tree with an explicit stack",
        scene: "deep",
        body: [
          "A composite's operations are usually recursive: each node calls the same operation on its children. In this entry's recorded run, Node v24.21.0 with its default stack size priced a cart nested 10,338 bundles deep by recursion and threw RangeError at 10,339. This boundary moved by about one level between runs. A loop that uses an array as its stack walked the same kind of cart 1,000,000 deep.",
          "The Go lab priced a cart 100,000 deep by recursion. Per node, recursion took 1.21 ns to 2.83 ns and the explicit stack 6.68 ns to 16.8 ns, so recursion was faster (go test -bench, median of 6 runs). These are local runs on one Apple M4 Pro, and the numbers vary by machine. An explicit stack is for runtimes with a small call stack, to get past the depth limit.",
        ],
      },
    ],
  },
};
