import type { SceneId } from "@/entities/pattern/catalog/facade/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/facade.tsv
// 기록한 실행: research/verify/facade/run.sh (results.tsv, recordedRuns.ts)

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
        term: "하위 시스템",
        gloss:
          "함께 한 가지 일을 하는 클래스나 패키지 묶음입니다. lab에서는 inventory, pricing, payment, shipping입니다.",
      },
      {
        term: "퍼사드",
        gloss:
          "하위 시스템의 여러 인터페이스 앞에 하나로 묶인, 더 높은 수준의 인터페이스를 두는 구조 패턴입니다.",
      },
      {
        term: "약한 결합",
        gloss:
          "클라이언트가 하위 시스템의 구성 요소를 직접 알지 않아, 구성 요소를 바꿔도 클라이언트가 바뀌지 않는 관계입니다.",
      },
      {
        term: "API 게이트웨이",
        gloss: "서비스 묶음 앞에 둔 입구 하나로, 네트워크 수준에서 퍼사드와 비슷한 일을 합니다.",
        slug: "api-gateway",
      },
      {
        term: "갓 오브젝트",
        gloss: "너무 많은 일을 맡아 시스템의 거의 모든 클래스에 결합된 객체입니다.",
      },
    ],
    chapters: [
      {
        keyword: "하위 시스템 직접 호출",
        title: "클라이언트가 네 하위 시스템을 순서대로 부르기",
        scene: "direct",
        body: [
          "주문 하나를 받으려면 재고를 잡고, 가격을 매기고, 결제하고, 배송을 예약해야 합니다. 뒤 단계가 실패하면 결제를 환불하고 재고를 돌려놓습니다. 가장 쉬운 길은 웹, 모바일, 관리자, 구독 갱신 코드가 각자 이 네 **하위 시스템**을 순서대로 부르는 것입니다.",
          "이 항목의 기록은 Go로 작은 lab을 만들고 go/parser로 셌습니다. 주문 클라이언트 4개가 하위 시스템 패키지를 16번 import했고, 하위 시스템 호출은 32곳, 코드는 144줄이었습니다. 순서와 되돌리기를 확인하는 테스트도 클라이언트마다 3개씩 12개였습니다.",
        ],
        note: {
          kind: "limit",
          text: "호출 순서와 되돌리는 순서가 클라이언트마다 복사됐습니다. 하위 시스템 하나의 API가 바뀌면 어떻게 될까요?",
        },
      },
      {
        keyword: "하위 시스템 API 변경",
        title: "배송 API 하나가 바뀌면 클라이언트 네 곳을 고치는 문제",
        scene: "changeDirect",
        body: [
          "배송사가 무게로 값을 매기게 되어 shipping.Book이 무게를 담은 Request를 받게 됐습니다. 무게는 inventory.WeightGrams로 구합니다. 기록한 실행에서 클라이언트 쪽 파일 8개(코드 4개, 테스트 4개)가 바뀌었고, 32줄이 늘고 8줄이 줄었습니다. 하위 시스템 호출은 32곳에서 36곳이 됐습니다.",
          "GoF는 하위 시스템 사이의 통신과 의존을 줄이는 것을 흔한 설계 목표로 듭니다. 이 lab에서는 하위 시스템 하나의 변경이 그 하위 시스템을 부르는 모든 클라이언트로 퍼졌습니다.",
        ],
        note: {
          kind: "limit",
          text: "클라이언트가 하위 시스템의 구성과 순서를 모두 압니다. 그렇다면 하위 시스템 앞에 입구를 하나 두고, 클라이언트는 그 입구만 부르게 하면 어떨까요? 이것이 **퍼사드**입니다.",
        },
      },
      {
        keyword: "퍼사드",
        title: "하위 시스템 앞에 단순한 입구 하나 두기",
        scene: "facade",
        body: [
          "GoF의 **퍼사드**는 하위 시스템의 여러 인터페이스에 하나로 묶인 인터페이스를 주고, 하위 시스템을 쓰기 쉽게 하는 더 높은 수준의 인터페이스를 정의합니다. lab의 orders.Facade는 PlaceOrder 메서드 하나에 순서와 되돌리기를 담습니다. 주문 클라이언트는 하위 시스템을 import하지 않고, 코드는 144줄에서 20줄이 됐으며, 순서를 확인하는 테스트는 한 파일의 3개가 됐습니다.",
          "같은 배송 API 변경에서 하위 시스템 밖에서 바뀐 파일은 orders.go와 그 테스트 2개였고, 8줄이 늘고 2줄이 줄었습니다. 클라이언트 파일은 0개였습니다. GoF는 이런 **약한 결합** 덕분에 하위 시스템의 구성 요소를 클라이언트에 영향 없이 바꿀 수 있다고 씁니다.",
          "서비스 묶음 앞에 둔 **API 게이트웨이**도 Chris Richardson의 설명으로는 퍼사드 패턴과 비슷합니다. 기존 인터페이스를 원하는 모양에 맞추는 [어댑터](adapter)와 달리, 퍼사드는 새 인터페이스를 정의합니다.",
        ],
        note: {
          kind: "cost",
          text: "퍼사드 패키지와 그 테스트가 생겼고, 모든 주문이 이 메서드를 거칩니다. 퍼사드가 주지 않는 기능이 필요한 클라이언트는 어떻게 할까요?",
        },
      },
      {
        keyword: "퍼사드 밖 직접 호출",
        title: "퍼사드를 거치지 않는 길 남기기",
        scene: "bypass",
        body: [
          "GoF의 퍼사드는 필요한 애플리케이션이 하위 시스템 클래스를 직접 쓰는 것을 막지 않습니다. 컴파일러 예에서도 일부 특수한 애플리케이션은 하위 수준 클래스에 직접 접근해야 할 수 있다고 적습니다. Shalloway와 Trott도 퍼사드가 완전하지 않아 클라이언트가 쓸 수 없는 기능이 생길 수 있다고 씁니다. lab의 가격 미리보기 pricepreview는 pricing만 직접 부르고, go list -deps로 본 의존 패키지도 pricing 하나입니다.",
          "주문만큼은 퍼사드로만 하라는 것은 팀이 정하는 규칙입니다. 이 항목의 설정 예시는 golangci-lint depguard로 클라이언트 코드가 inventory, payment, shipping을 import하면 오류를 냅니다. 기록한 실행에서 직접 부르는 쪽은 파일 4개에서 import 12건이 걸렸고, 퍼사드 쪽은 0건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "규칙이 생기면 새 화면도 퍼사드에 메서드를 하나씩 더하기 쉬워집니다. 퍼사드가 모든 요청을 받기 시작하면 어떻게 될까요?",
        },
      },
      {
        keyword: "갓 오브젝트",
        title: "퍼사드가 모든 요청을 떠안는 문제",
        scene: "grown",
        body: [
          "refactoring.guru는 퍼사드가 앱의 모든 클래스에 결합된 **갓 오브젝트**가 될 수 있다고 경고하고, 관련 없는 기능은 별도 퍼사드로 나누거나 너무 커지면 일부를 새 퍼사드로 빼라고 권합니다.",
          "측정을 위해 lab에 만든 facade-grown 상태에서 퍼사드는 장바구니, 상품 페이지, 고객 지원, 주문 내역 화면용 메서드를 하나씩 받아 메서드가 1개에서 5개가 됐습니다. 새 메서드는 하위 시스템을 그대로 부를 뿐입니다. pricepreview도 퍼사드의 PreviewPrice를 부르게 바꾸자, go list -deps로 본 의존 패키지가 pricing 1개에서 inventory, orders, payment, pricing, shipping 5개가 됐습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Subsystem",
        gloss:
          "A group of classes or packages that do one job together. In the lab: inventory, pricing, payment and shipping.",
      },
      {
        term: "Facade",
        gloss:
          "A structural pattern that puts a unified, higher-level interface in front of the set of interfaces in a subsystem.",
      },
      {
        term: "Weak coupling",
        gloss:
          "Clients don't know the subsystem's components directly, so the components can change without the clients changing.",
      },
      {
        term: "API gateway",
        gloss:
          "One entry in front of a set of services, doing at the network level something similar to a facade.",
        slug: "api-gateway",
      },
      {
        term: "God object",
        gloss:
          "An object that does so much that it is coupled to almost every class in the system.",
      },
    ],
    chapters: [
      {
        keyword: "Calling the subsystems directly",
        title: "Clients call four subsystems in order",
        scene: "direct",
        body: [
          "Taking an order means reserving stock, pricing it, charging the customer and booking shipping. When a later step fails, the payment is refunded and the stock released. The easiest path is for the web, mobile, admin and subscription renewal code to each call these four **subsystems** in order.",
          "The recorded runs for this entry built a small Go lab and counted with go/parser. The 4 order clients imported subsystem packages 16 times, with 32 subsystem calls and 144 code lines. Tests that check the order and the undo steps came to 3 per client, 12 in all.",
        ],
        note: {
          kind: "limit",
          text: "The order of the calls and of the undo steps is copied into every client. What happens when one subsystem's API changes?",
        },
      },
      {
        keyword: "Subsystem API change",
        title: "One shipping API change rewrites four clients",
        scene: "changeDirect",
        body: [
          "The carrier now prices by weight, so shipping.Book takes a Request that carries the weight, which comes from inventory.WeightGrams. In the recorded run, 8 client-side files changed (4 code, 4 test), adding 32 lines and removing 8. Subsystem calls went from 32 to 36.",
          "GoF name minimizing the communication and dependencies between subsystems as a common design goal. In this lab, a change in one subsystem spread to every client that calls it.",
        ],
        note: {
          kind: "limit",
          text: "Every client knows how the subsystems fit together and in what order. What if the subsystems had one entry in front of them, and clients called only that? That is a **facade**.",
        },
      },
      {
        keyword: "Facade",
        title: "Put one simple entry in front of the subsystems",
        scene: "facade",
        body: [
          "GoF's **facade** provides a unified interface to a set of interfaces in a subsystem, and defines a higher-level interface that makes the subsystem easier to use. In the lab, orders.Facade holds the order and the undo steps in one method, PlaceOrder. The order clients import no subsystem, their code went from 144 lines to 20, and the tests that check the order became 3 in one file.",
          "The same shipping API change touched 2 files outside the subsystems, orders.go and its test, adding 8 lines and removing 2. 0 client files changed. GoF write that this **weak coupling** lets you vary the components of the subsystem without affecting its clients.",
          "An **API gateway** in front of a set of services is, as Chris Richardson describes it, similar to the Facade pattern. Unlike an [adapter](adapter), which makes an existing interface fit the one wanted, a facade defines a new interface.",
        ],
        note: {
          kind: "cost",
          text: "There is now a facade package and its tests, and every order goes through this one method. What about a client that needs something the facade doesn't offer?",
        },
      },
      {
        keyword: "Going around the facade",
        title: "Leave a way past the facade",
        scene: "bypass",
        body: [
          "GoF's facade doesn't prevent applications from using subsystem classes if they need to. In the compiler example, some specialized applications might need to access the lower-level classes directly. Shalloway and Trott also note that because the facade is not complete, certain functionality may be unavailable to the client. The lab's price preview, pricepreview, calls pricing directly, and go list -deps shows pricing as its only shop dependency.",
          "Placing orders only through the facade is a rule a team chooses. This entry's config example uses golangci-lint depguard to fail when client code imports inventory, payment or shipping. In the recorded run 12 imports in 4 files were flagged on the direct side, and 0 on the facade side.",
        ],
        note: {
          kind: "limit",
          text: "With a rule in place, it's easy for each new screen to add one more method to the facade. What happens when the facade starts taking every request?",
        },
      },
      {
        keyword: "God object",
        title: "The facade takes on every request",
        scene: "grown",
        body: [
          "refactoring.guru warns that a facade can become a **god object** coupled to all classes of an app, and suggests an additional facade for unrelated features, or extracting part of a facade that has grown too big into a new one.",
          "In facade-grown, a state built in the lab for this measurement, the facade took one method each for the cart, product page, support tool and order history screens, going from 1 method to 5. The new methods only pass calls through to the subsystems. When pricepreview was switched to the facade's PreviewPrice too, go list -deps showed its shop dependencies go from 1, pricing, to 5: inventory, orders, payment, pricing and shipping.",
        ],
      },
    ],
  },
};
