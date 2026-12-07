import type { SceneId } from "@/entities/pattern/catalog/state/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/state.tsv
// 기록한 실행: research/verify/state/run.sh (results.tsv, recordedRuns.ts)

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
        term: "불가능한 전이",
        gloss: "업무 규칙상 일어나면 안 되는데 코드가 받아들이는 상태 변화입니다.",
      },
      {
        term: "상태 머신",
        gloss:
          "대상이 언제나 정해진 상태 하나에 있고, 이벤트에 따라 정해진 다음 상태로만 옮기는 모델입니다.",
      },
      {
        term: "전이 표",
        gloss: "상태마다 받는 이벤트와 그 이벤트가 이끄는 다음 상태를 적은 표입니다.",
      },
      {
        term: "완전성 검사",
        gloss:
          "열거형이나 유니온의 모든 멤버를 switch가 처리했는지 컴파일러나 린터가 확인하는 일입니다.",
      },
      {
        term: "서킷 브레이커",
        gloss:
          "실패가 이어지는 대상을 잠시 부르지 않고 바로 실패시키는, 상태 머신으로 만드는 패턴입니다.",
        slug: "circuit-breaker",
      },
    ],
    chapters: [
      {
        keyword: "상태 플래그",
        title: "단계마다 불리언 플래그 두기",
        scene: "flags",
        body: [
          "주문은 결제, 배송, 배송 완료를 거치고, 배송 전에는 취소할 수 있습니다. 가장 쉬운 길은 단계마다 불리언 플래그를 두고, 이벤트를 받을 때마다 플래그 몇 개를 확인하는 것입니다.",
          "이 항목의 lab은 Go 주문 하나에 isPaid, isShipped, isDelivered, isCancelled 네 플래그를 두었습니다. pay, ship, deliver, cancel이 각자 if로 플래그를 확인한 뒤 자기 플래그를 켭니다. 고객에게 보여 줄 상태 이름은 Status가 플래그를 차례로 보고 정합니다.",
        ],
        note: {
          kind: "limit",
          text: "플래그 4개로는 조합 16가지를 만들 수 있지만 의미 있는 단계는 다섯입니다. 조건 하나에서 확인이 빠지면 어떻게 될까요?",
        },
      },
      {
        keyword: "불가능한 전이",
        title: "취소한 주문이 배송되는 전이",
        scene: "property",
        body: [
          "lab의 ship은 빠진 확인을 보여 주려고 일부러 결제 여부만 보고 취소 플래그는 보지 않게 썼습니다. 이런 누락을 찾으려고 길이 1에서 6까지의 이벤트 순서 5,460개를 모두 새 주문에 돌리고, 받아들여진 이벤트를 코드와 따로 쓴 규칙으로 검사했습니다. 규칙은 취소 뒤에는 어떤 이벤트도 받지 않고, 배송은 결제 뒤에만 받는다는 식입니다.",
          "기록한 실행에서 528개 순서가 규칙을 어겼고, 가장 짧은 예는 결제, 취소, 배송이었습니다. 이 **불가능한 전이** 뒤에 주문은 isCancelled와 isShipped가 함께 켜지고, Status는 cancelled를 보여 줍니다. GoF는 상태를 내부 데이터 값으로만 정하면 상태 전이에 명시적인 표현이 없고 변수 대입으로만 나타난다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "가능한 상태와 전이가 조건문 네 곳에 흩어져 있습니다. 그렇다면 상태를 값 하나로 두고, 상태마다 받는 이벤트를 한곳에 적으면 어떨까요? 이것이 **상태 머신**입니다.",
        },
      },
      {
        keyword: "상태 머신",
        title: "상태 하나와 전이 표로 바꾸기",
        scene: "table",
        body: [
          "**상태 머신**에서 주문은 언제나 정해진 상태 하나에 있고, 이벤트가 오면 정해진 다음 상태로 옮깁니다. lab의 두 번째 버전은 State 값 하나와 **전이 표**를 둡니다. 표에는 상태마다 받는 이벤트와 다음 상태가 있고, 표에 없는 이벤트는 거부되며 주문은 그대로 남습니다. GoF는 Cargill이 입력을 다음 상태로 잇는 표로 상태 중심 코드에 구조를 준 방법을 소개합니다.",
          "같은 테스트를 이 버전에 돌리자 5,460개 순서가 모두 규칙을 지켰습니다. 취소된 주문에 온 ship은 거부됩니다. 이 항목의 TypeScript 예시는 주문을 status로 구분하는 유니온으로 두어, 상태마다 자기 데이터만 갖게 합니다.",
        ],
        note: {
          kind: "cost",
          text: "GoF는 표 방식이 전이 기준을 덜 드러내고 전이에 동작을 붙이기 어렵다고 적습니다. 그리고 상태를 하나 더하면 어디를 고쳐야 할까요?",
        },
      },
      {
        keyword: "완전성 검사",
        title: "포장 단계를 더할 때 고칠 곳 찾기",
        scene: "addState",
        body: [
          "결제와 배송 사이에 포장(packed) 단계를 더했습니다. 배송은 포장 뒤에만, 취소는 포장 전에만 됩니다. go/parser로 바뀐 선언을 세자 플래그 버전은 새 메서드 pack을 포함해 9곳, 전이 표 버전은 7곳이었습니다. 전이 표 버전의 Fire는 바뀌지 않았습니다.",
          "상수만 먼저 더한 상태에서 golangci-lint의 exhaustive 린터를 돌렸습니다. 이 린터는 열거형 상수를 빠뜨린 switch와 맵 리터럴을 짚는 **완전성 검사**를 합니다. 전이 표 버전에서는 4곳을 짚었고, 그 4곳이 상수 선언과 이벤트 목록 말고 바뀐 선언 전부였습니다. 플래그 버전에서는 Event.String과 Fire 2곳만 짚었고, ship과 cancel의 조건, Status, Order 구조체, 새 pack 메서드는 짚지 못했습니다. TypeScript에서는 switch의 default에서 값을 never에 대입해 두면, 유니온에 멤버를 더하고 처리하지 않은 곳이 tsc 오류 TS2322가 됩니다.",
          "포장을 처리한 플래그 버전에 다시 테스트를 돌리자 19,530개 순서 중 1,244개가 규칙을 어겼습니다. 가장 짧은 예는 결제, 취소, 포장입니다. 새 pack도 ship처럼 취소 플래그를 보지 않았기 때문입니다. 전이 표 버전은 0개였습니다.",
        ],
        note: {
          kind: "limit",
          text: "전이 표는 다음 상태만 적습니다. 상태마다 하는 일이 크게 다르면 그 동작은 어디에 둘까요? GoF의 답은 상태마다 객체를 두는 것입니다.",
        },
      },
      {
        keyword: "상태 객체",
        title: "상태마다 동작을 객체로 나누기",
        scene: "objects",
        body: [
          "GoF의 상태 패턴은 상태마다 클래스를 두고, 컨텍스트는 상태별 요청을 현재 상태 객체에 넘깁니다. 상태가 바뀌면 컨텍스트가 쓰는 상태 객체가 바뀌고, 객체는 클래스를 바꾼 것처럼 동작합니다. 다음 상태는 컨텍스트나 상태 객체가 정합니다. 상태별 동작이 한 객체에 모이는 대신 클래스가 늘고, 다음 상태를 정하는 상태 객체는 다른 상태를 알게 됩니다.",
          "GoF는 표 방식이 전이를 정의하는 데, 상태 패턴이 상태별 동작을 모델링하는 데 초점이 있다고 구분합니다. 상태 머신은 Go의 http.ConnState, RFC 9293이 정의한 TCP 연결, AWS가 [사가](saga) 오케스트레이션 예시에 쓴 Step Functions에도 있습니다. Microsoft는 **서킷 브레이커** 프록시를 Closed, Open, Half-Open 상태를 가진 상태 머신으로 구현할 수 있다고 설명합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Illegal transition",
        gloss: "A state change the business rules forbid but the code accepts.",
      },
      {
        term: "State machine",
        gloss:
          "A model where the object is always in exactly one state and an event moves it only to a defined next state.",
      },
      {
        term: "Transition table",
        gloss:
          "A table listing, for each state, the events it accepts and the state each one leads to.",
      },
      {
        term: "Exhaustiveness check",
        gloss: "A compiler or linter check that a switch handles every member of an enum or union.",
      },
      {
        term: "Circuit breaker",
        gloss:
          "A pattern, built as a state machine, that stops calling a failing dependency for a while and fails fast instead.",
        slug: "circuit-breaker",
      },
    ],
    chapters: [
      {
        keyword: "State flags",
        title: "One boolean flag per step",
        scene: "flags",
        body: [
          "An order is paid, shipped and delivered, and can be cancelled before it ships. The easiest path is a boolean flag per step, with a few flags checked whenever an event arrives.",
          "This entry's lab gives a Go order four flags: isPaid, isShipped, isDelivered and isCancelled. Pay, ship, deliver and cancel each check flags in an if and then set their own. The status shown to the customer comes from Status, which looks at the flags in turn.",
        ],
        note: {
          kind: "limit",
          text: "Four flags can form 16 combinations, but there are five meaningful steps. What happens when one check misses a flag?",
        },
      },
      {
        keyword: "Illegal transition",
        title: "A cancelled order gets shipped",
        scene: "property",
        body: [
          "The lab's ship is written on purpose to look at whether the order is paid but not at the cancel flag, as a missed check. To find gaps like this, every event sequence of length 1 to 6, 5,460 in all, was replayed on a new order, and the accepted events were checked against rules written apart from the code. The rules say, for example, that nothing is accepted after a cancel and that shipping comes only after payment.",
          "In the recorded run 528 sequences broke a rule, and the shortest was pay, cancel, ship. After this **illegal transition** the order has both isCancelled and isShipped set, and Status shows cancelled. GoF write that when an object defines its state solely by internal data values, its state transitions have no explicit representation and only show up as assignments to variables.",
        ],
        note: {
          kind: "limit",
          text: "The possible states and transitions are spread over four conditionals. What if the state were one value, and the events each state accepts were written in one place? That is a **state machine**.",
        },
      },
      {
        keyword: "State machine",
        title: "One state value and a transition table",
        scene: "table",
        body: [
          "In a **state machine** the order is always in exactly one state, and an event moves it to a defined next state. The lab's second version keeps one State value and a **transition table**. The table lists, for each state, the events it accepts and the next state; an event not in the table is rejected and the order stays as it was. GoF describe Cargill's approach of imposing structure on state-driven code with tables that map inputs to state transitions.",
          "The same test on this version found all 5,460 sequences following the rules. A ship sent to a cancelled order is rejected. This entry's TypeScript example makes the order a union discriminated by status, so each state carries only its own data.",
        ],
        note: {
          kind: "cost",
          text: "GoF note that a table makes the transition criteria less explicit and that it's difficult to add actions to the transitions. And where does the code change when a state is added?",
        },
      },
      {
        keyword: "Exhaustiveness check",
        title: "Find what to change when a packing step is added",
        scene: "addState",
        body: [
          "A packed step went in between payment and shipping. Shipping now comes only after packing, and cancelling only before it. Counting changed declarations with go/parser gave 9 in the flag version, including the new pack method, and 7 in the table version, where Fire didn't change.",
          "With only the new constants added, golangci-lint's exhaustive linter was run. It performs an **exhaustiveness check**, reporting switches and map literals that miss a constant of an enum type. In the table version it flagged 4 places, which were every changed declaration apart from the constant blocks and the event list. In the flag version it flagged 2, Event.String and Fire, and missed the conditions in ship and cancel, Status, the Order struct and the new pack method. In TypeScript, assigning the value to never in the switch's default turns each such switch that doesn't handle a new union member into tsc error TS2322.",
          "Run again on the flag version with packing handled, the test found 1,244 of 19,530 sequences breaking a rule. The shortest was pay, cancel, pack, because the new pack, like ship, didn't look at the cancel flag. The table version had 0.",
        ],
        note: {
          kind: "limit",
          text: "A transition table records only the next state. When each state does very different work, where does that behavior go? GoF's answer is an object per state.",
        },
      },
      {
        keyword: "State objects",
        title: "Split the behavior into one object per state",
        scene: "objects",
        body: [
          "GoF's State pattern has a class per state, and the context delegates state-specific requests to the current state object. When the state changes, the context switches the state object it uses, and the object appears to change its class. Either the context or the state objects decide which state comes next. State-specific behavior is localized in one object, at the cost of more classes, and a state object that picks its successor knows about at least one other state.",
          "GoF sum up the difference as the State pattern modeling state-specific behavior, whereas the table-driven approach focuses on defining state transitions. State machines also sit behind Go's http.ConnState, the TCP connection that RFC 9293 defines, and the Step Functions workflow AWS uses in its [saga](saga) orchestration example. Microsoft describes implementing the **circuit breaker** proxy as a state machine with Closed, Open and Half-Open states.",
        ],
      },
    ],
  },
};
