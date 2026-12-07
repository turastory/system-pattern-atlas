import type { SceneId } from "@/entities/pattern/catalog/law-of-demeter/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/law-of-demeter.tsv
// 기록한 실행: research/verify/law-of-demeter/run.sh (results.tsv, recordedRuns.ts)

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
        term: "기차 사고",
        gloss:
          "a.B().C().D()처럼 호출이 돌려준 객체에 다시 메서드를 부르며 이어지는 메서드 체인입니다.",
      },
      {
        term: "디미터 법칙",
        gloss:
          "각 단위는 가까운 단위에 대해서만 제한된 지식을 가지고, 가까운 친구하고만 말해야 한다는 객체 지향 설계의 스타일 규칙입니다.",
      },
      {
        term: "묻지 말고 시키기",
        gloss: "객체에서 데이터를 꺼내 처리하는 대신 객체에게 할 일을 시키라는 원칙입니다.",
      },
      {
        term: "넓은 인터페이스",
        gloss:
          "객체 구조를 감추려고 둔 보조 메서드가 많아져 클래스의 메서드 목록이 길어진 상태입니다.",
      },
      {
        term: "클래스 형태",
        gloss:
          "실제 객체 대신 클래스와 타입만 보고 가까운 대상을 정하는 디미터 법칙의 형태로, 효율적으로 계산할 수 있습니다.",
      },
    ],
    chapters: [
      {
        keyword: "기차 사고",
        title: "주문에서 주소까지 줄줄이 묻기",
        scene: "ask",
        body: [
          "택배 라벨, 청구서, 세금, 배송 예상일, 사기 탐지 코드가 모두 주문한 고객의 주소를 읽습니다. 가장 쉬운 길은 클라이언트마다 o.Customer().Address().City()처럼 주문에서 고객으로, 고객에서 주소로 타고 들어가는 것입니다. Martin Fowler는 목 객체를 즐겨 쓰는 테스터들이 getThis().getThat().getTheOther() 모양의 메서드 체인을 **기차 사고**라 부르며 피하자고 더 자주 말한다고 적습니다.",
          "이 항목의 기록은 Go로 작은 lab을 만들고 go/ast로 셌습니다. 클라이언트 5개의 코드에 호출이 돌려준 객체에 다시 메서드를 부르는 체인이 13개 있었고, 그중 11개는 호출 3개가 이어진 체인이었습니다. 체인은 클라이언트 파일 5개 모두에 있었습니다.",
        ],
        note: {
          kind: "limit",
          text: "클라이언트 다섯 곳이 모두 Customer 안에 Address가 하나 있다는 구조를 압니다. 그 구조가 바뀌면 어떻게 될까요?",
        },
      },
      {
        keyword: "내부 구조 변경",
        title: "주소를 둘로 나누자 깨지는 클라이언트 다섯 곳",
        scene: "split",
        body: [
          "택배는 집으로, 청구서는 회사로 받는 고객이 생겨 Customer의 주소를 배송 주소와 청구 주소로 나눴습니다. Address 메서드는 Shipping과 Billing으로 바뀌었습니다. 클라이언트를 그대로 두고 order 패키지만 바꿔 빌드하자 클라이언트 파일 5개에서 컴파일 오류 9건이 났습니다.",
          "고친 뒤의 diff에서는 클라이언트 코드 파일 5개를 포함해 파일 9개가 바뀌었고, 24줄이 늘고 19줄이 줄었습니다. 청구서와 세금의 테스트 2개는 청구 주소가 달라져 기대값이 바뀌었습니다.",
          "Google의 Testing on the Toilet은 이런 클래스가 다른 객체들의 내부 구조에 의존해, 그중 하나가 바뀌면 깨질 수 있다고 씁니다. 테스트하려면 이어진 객체를 모두 목으로 만들어야 하고, 그 API가 바뀌면 테스트도 모두 깨진다고 덧붙입니다.",
        ],
        note: {
          kind: "limit",
          text: "주소의 내부 구조가 바뀌었을 뿐인데 주소를 읽는 모든 클라이언트가 바뀌었습니다. 그렇다면 클라이언트가 직접 받은 객체에만 말을 걸게 하면 어떨까요? 이것이 **디미터 법칙**입니다.",
        },
      },
      {
        keyword: "디미터 법칙",
        title: "가까운 객체에만 말 걸기",
        scene: "tell",
        body: [
          "**디미터 법칙**은 1987년 가을 Northeastern 대학교에서 Ian Holland가 처음 제안한 객체 지향 설계의 스타일 규칙입니다. 일반형은 각 단위가 가까운 단위에 대해서만 제한된 지식을 가지고, 친구하고만 말하고 낯선 이와는 말하지 않는다는 것입니다. 메서드에 적용하면 가까운 대상은 자기 클래스, 인자의 클래스, 자기 부분의 클래스(필드와 자기 메서드가 돌려주는 타입), 그 메서드 안에서 만든 객체의 클래스입니다.",
          "lab의 tell 상태에서 클라이언트는 o.ShipCity(), o.BillCountry()처럼 받은 주문의 메서드만 부릅니다. Order는 자기 필드인 Customer에게 묻고, Customer는 자기 필드인 Address를 읽습니다. 메서드 이름은 값을 어디에 쓰는지(배송은 Ship, 청구는 Bill)를 담습니다. 클라이언트 코드의 체인은 0개였습니다.",
          "같은 주소 분리에서 클라이언트를 그대로 두고 빌드해도 컴파일 오류는 0건이었습니다. 바뀐 파일은 customer.go, sample.go와 기대값이 바뀐 테스트 2개였고, 클라이언트 코드 파일은 0개였습니다. Martin Fowler는 객체에서 데이터를 꺼내 처리하는 대신 객체에게 할 일을 시키라는 원칙을 **묻지 말고 시키기**(Tell-Don't-Ask)로 소개합니다. GoF는 [퍼사드](facade)가 클라이언트를 하위 시스템 구성 요소로부터 가려, 클라이언트가 다루는 객체 수를 줄인다고 설명합니다.",
        ],
        note: {
          kind: "cost",
          text: "Order와 Customer에 클라이언트 대신 값을 건네는 메서드가 생겼습니다. 이 메서드는 몇 개나 될까요?",
        },
      },
      {
        keyword: "넓은 인터페이스",
        title: "전달 메서드가 쌓이는 비용",
        scene: "wide",
        body: [
          "이 lab에서 Order의 메서드는 2개에서 10개가 됐고, 그중 9개는 본문이 Customer의 메서드를 부르는 한 줄인 전달 메서드였습니다. Customer도 2개에서 9개가 됐고, 8개가 Address로 넘기는 전달 메서드였습니다. order 패키지 코드는 36줄에서 51줄이 됐습니다.",
          "Karl Lieberherr의 페이지는 Mitch Wand가 꺼낸 논점으로, 디미터 법칙이 메서드 수준에서는 좁은 인터페이스로 이어지지만, 클래스 수준에서는 객체 구조를 직접 파고드는 대신 보조 메서드를 많이 두게 해 **넓은 인터페이스**로 이어진다고 적습니다. Fowler도 메서드 체인이 나쁜 냄새라면, 전달 메서드로 부푼 중개 객체도 나쁜 냄새라고 씁니다. 그는 이 법칙을 디미터의 제안이라고 불렀다면 더 편했겠다고 덧붙입니다.",
          "Fowler의 리팩터링 카탈로그에는 aPerson.department.manager를 aPerson.manager로 바꾸는 위임 숨기기(Hide Delegate)와 그 반대인 중개자 제거하기(Remove Middle Man)가 함께 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "어디까지 체인을 허용할지는 팀이 정합니다. 그 규칙을 도구로 검사하면 무엇을 잡고 무엇을 놓칠까요?",
        },
      },
      {
        keyword: "클래스 형태",
        title: "문법으로 세는 검사의 한계",
        scene: "lint",
        body: [
          "이 항목의 설정 예시는 ESLint의 no-restricted-syntax에 셀렉터를 주어, 호출이 돌려준 객체에 호출하고 그 결과에 다시 호출하는 체인을 오류로 냅니다. 기록한 실행에서 lab의 ask 클라이언트를 TypeScript로 옮긴 파일에 12건을 보고했습니다. 호출 3개 이상인 체인 11개 가운데 호출 4개짜리 하나가 2건으로 잡혔습니다. 페이지의 TypeScript 예시에는 0건이었습니다.",
          "같은 규칙은 자기 자신을 돌려주는 쿼리 빌더 체인과 배열 메서드 체인에 3건을 보고했고, order.customer.address.city 같은 속성 체인은 0건으로 놓쳤습니다. Lieberherr는 타입만 보는 **클래스 형태**는 효율적으로 계산할 수 있지만 정말 원하는 규칙은 객체 형태이고, 프로그램이 객체 형태를 지키는지는 판정할 수 없다고 적습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Train wreck",
        gloss:
          "A method chain such as a.B().C().D(), where each call is made on the object the previous call returned.",
      },
      {
        term: "Law of Demeter",
        gloss:
          "A style rule for object-oriented design: each unit should have only limited knowledge about units closely related to it, and only talk to its friends.",
      },
      {
        term: "Tell-Don't-Ask",
        gloss:
          "A principle that says to tell an object what to do rather than ask it for data and act on that data.",
      },
      {
        term: "Wide interface",
        gloss:
          "A class whose method list has grown with auxiliary methods that hide the object structure behind it.",
      },
      {
        term: "Class form",
        gloss:
          "The form of the Law of Demeter that decides what is closely related from classes and types rather than objects; it is efficiently computable.",
      },
    ],
    chapters: [
      {
        keyword: "Train wreck",
        title: "Walk from the order to the address",
        scene: "ask",
        body: [
          "The shipping label, invoice, tax, delivery estimate and fraud check code all read the address of the customer who placed the order. The easiest path is for each client to walk from the order to the customer to the address, as in o.Customer().Address().City(). Martin Fowler writes that mockist testers talk more about avoiding **train wrecks**: method chains of the style getThis().getThat().getTheOther().",
          "The recorded runs for this entry built a small Go lab and counted with go/ast. The code of the 5 clients held 13 chains where a method is called on an object another call returned, 11 of them three calls long. All 5 client files had chains.",
        ],
        note: {
          kind: "limit",
          text: "All five clients know that a Customer holds one Address. What happens when that structure changes?",
        },
      },
      {
        keyword: "Inner structure change",
        title: "Splitting the address breaks five clients",
        scene: "split",
        body: [
          "Some customers now want parcels at home and bills at the office, so the Customer's address was split into a shipping and a billing address. The Address method became Shipping and Billing. Building with only the order package changed and the clients as they were gave 9 compile errors in 5 client files.",
          "After the fix, the diff touched 9 files including all 5 client code files, adding 24 lines and removing 19. The invoice and tax tests changed their expected values because the billing address now differs.",
          "Google's Testing on the Toilet says such a class depends on other objects' internal structure, so if any of them change, the class could break. It adds that testing it means mocking every object in the chain, and that changes to their API break all of those tests.",
        ],
        note: {
          kind: "limit",
          text: "Only the inner structure of the address changed, yet every client that reads it changed. What if clients talked only to the objects they were handed? That is the **Law of Demeter**.",
        },
      },
      {
        keyword: "Law of Demeter",
        title: "Talk only to closely related objects",
        scene: "tell",
        body: [
          "The **Law of Demeter** is a style rule for object-oriented design, first proposed at Northeastern University in the fall of 1987 by Ian Holland. Its general form: each unit should have only limited knowledge about other units, only units closely related to it; each unit should only talk to its friends and not to strangers. Applied to a method, the closely related ones are its own class, its argument classes, its immediate part classes (data members and the return types of its class's methods), and the classes of objects it creates.",
          "In the lab's tell state, clients call only methods of the order they were handed, such as o.ShipCity() and o.BillCountry(). The Order asks its field, the Customer, and the Customer reads its field, the Address. The method names say what the value is used for (Ship for shipping, Bill for billing). The client code had 0 chains.",
          "Building after the same split with the clients as they were gave 0 compile errors. The changed files were customer.go, sample.go and the two tests whose expected values changed; 0 client code files changed. Martin Fowler presents **Tell-Don't-Ask** as the principle of telling an object what to do rather than asking it for data and acting on that data. GoF explain that a [facade](facade) shields clients from subsystem components, reducing the number of objects that clients deal with.",
        ],
        note: {
          kind: "cost",
          text: "Order and Customer now have methods that hand values to the clients. How many of them are there?",
        },
      },
      {
        keyword: "Wide interface",
        title: "The forwarding methods pile up",
        scene: "wide",
        body: [
          "In this lab, Order went from 2 methods to 10, and 9 of them were forwarding methods whose body is one call to a Customer method. Customer went from 2 to 9, with 8 forwarding to the Address. The order package went from 36 code lines to 51.",
          "Karl Lieberherr's page, crediting the point to Mitch Wand, says that at the method level the Law of Demeter leads to narrow interfaces, but at the class level it leads to a **wide interface**, because it requires many auxiliary methods instead of digging directly into the object structures. Fowler writes that while method chains are a smell, middle men objects bloated with forwarding methods are also a smell. He adds that he would be more comfortable with the law if it were called the Suggestion of Demeter.",
          "Fowler's refactoring catalog lists Hide Delegate, which turns aPerson.department.manager into aPerson.manager, together with its inverse, Remove Middle Man.",
        ],
        note: {
          kind: "limit",
          text: "How much chaining to allow is a team's call. What does a tool that checks that rule catch, and what does it miss?",
        },
      },
      {
        keyword: "Class form",
        title: "What a syntax check can count",
        scene: "lint",
        body: [
          "This entry's config example gives ESLint's no-restricted-syntax a selector that fails a call on the result of a call on the result of another call. In the recorded run it reported 12 times on the lab's ask clients ported to TypeScript. Of the 11 chains of three calls or more, the one four calls long was reported twice. It reported 0 on the page's TypeScript example.",
          "The same rule reported 3 times on a query builder that returns itself and on a chain of array methods, and missed a property chain such as order.customer.address.city with 0 reports. Lieberherr writes that the **class form**, which looks only at types, is efficiently computable, but the object form expresses the rule we really want, and whether a program satisfies the object form is undecidable.",
        ],
      },
    ],
  },
};
