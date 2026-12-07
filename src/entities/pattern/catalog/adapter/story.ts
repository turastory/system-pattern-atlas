import type { SceneId } from "@/entities/pattern/catalog/adapter/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/adapter.tsv
// 기록한 실행: research/verify/adapter/run.sh (results.tsv, recordedRuns.ts)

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
        term: "어댑터",
        gloss:
          "클래스의 인터페이스를 클라이언트가 기대하는 다른 인터페이스로 바꾸는 구조 패턴입니다. 다른 이름은 Wrapper입니다.",
      },
      {
        term: "타깃",
        gloss: "클라이언트가 쓰는 도메인 인터페이스입니다. lab에서는 payments.Gateway입니다.",
      },
      {
        term: "어댑티",
        gloss:
          "맞춰야 할 기존 인터페이스를 가진 클래스입니다. lab에서는 결제 SDK의 클라이언트입니다.",
      },
      {
        term: "객체 어댑터",
        gloss: "어댑티를 상속하지 않고 필드로 품어 타깃을 구현하는 어댑터입니다.",
      },
      {
        term: "부패 방지 계층",
        gloss:
          "외부 시스템의 인터페이스에 더해 모델의 의미까지 내 도메인 모델로 번역하는 격리 계층입니다.",
        slug: "anti-corruption-layer",
      },
    ],
    chapters: [
      {
        keyword: "SDK 직접 호출",
        title: "결제 SDK를 checkout 코드에서 바로 부르기",
        scene: "direct",
        body: [
          "가게의 checkout 코드는 주문, 구독 갱신, 기프트 카드 결제와 환불에 결제 SDK를 부릅니다. 가장 쉬운 길은 SDK 클라이언트를 함수 인자로 받아 SDK 메서드를 바로 부르는 것입니다.",
          "이 항목의 기록은 Go로 작은 lab을 만들고 go/parser로 셌습니다. checkout 파일 5개가 모두 acme SDK를 import했고, SDK 호출은 5곳이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "checkout 코드가 acme SDK의 타입과 메서드 이름에 묶였습니다. 다른 결제 대행사로 옮기면 어떻게 될까요?",
        },
      },
      {
        keyword: "인터페이스 불일치",
        title: "SDK를 바꾸면 checkout 파일 다섯 개를 고치는 문제",
        scene: "swapDirect",
        body: [
          "새 zeta SDK는 결제를 승인(Authorize)과 매입(Capture) 두 단계로 나누고, 금액을 통화와 묶은 Money 타입으로 받습니다. acme의 CreatePayment 한 번과 모양이 다릅니다.",
          "기록한 실행에서 직접 부르는 쪽은 SDK를 바꾸자 checkout 파일 5개가 모두 바뀌었고, 26줄이 늘고 23줄이 줄었습니다. SDK 호출은 5곳에서 8곳이 됐습니다.",
          "GoF는 같은 상황을 그리기 편집기 예로 설명합니다. 툴킷의 TextView 클래스를 재사용하고 싶지만, 인터페이스가 편집기가 요구하는 Shape 인터페이스와 맞지 않아 그대로 쓸 수 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "SDK의 인터페이스가 곧 checkout의 인터페이스가 되어, SDK가 바뀌면 checkout이 바뀝니다. 그렇다면 checkout이 원하는 인터페이스를 checkout 쪽에서 정하고 SDK를 거기에 맞추면 어떨까요?",
        },
      },
      {
        keyword: "어댑터",
        title: "원하는 인터페이스에 SDK를 맞추는 어댑터 두기",
        scene: "adapter",
        body: [
          "**어댑터**는 클래스의 인터페이스를 클라이언트가 기대하는 다른 인터페이스로 바꿉니다. GoF는 클라이언트가 쓰는 도메인 인터페이스를 **타깃**, 맞춰야 할 기존 인터페이스를 가진 쪽을 **어댑티**라고 부릅니다. 클라이언트가 어댑터의 연산을 부르면 어댑터가 어댑티의 연산을 불러 요청을 처리합니다.",
          "lab에서 타깃은 payments.Gateway이고, payments/acme.go의 Acme 구조체가 acme 클라이언트를 필드로 품어 Gateway를 구현합니다. 어댑티를 상속하지 않고 품는 이 형태가 **객체 어댑터**입니다. 어떤 SDK로 Gateway를 만들지 고르는 연결 코드 wire.go도 payments에 둡니다. Go에는 상속이 없고, 필요한 메서드를 가진 타입은 선언 없이 인터페이스를 구현합니다.",
          "같은 SDK 교체에서 바뀐 파일은 3개였고 모두 payments 패키지였습니다. acme.go를 지우고 zeta.go 29줄을 더하고 wire.go 두 줄을 바꿨습니다. checkout 파일은 0개였습니다. 이 0개는 SDK를 고르는 wire.go를 payments에 둔 결과이고, 직접 부르는 쪽에서는 같은 연결 코드가 checkout/wire.go라 바뀐 5개에 들어갔습니다.",
        ],
        note: {
          kind: "cost",
          text: "줄 수로는 직접 부르는 쪽보다 많이 바뀌었습니다(+31 -35). Gateway와 어댑터라는 층이 생기고, 모든 결제 호출이 인터페이스를 한 번 거칩니다. 이 간접 호출은 얼마나 들까요?",
        },
      },
      {
        keyword: "간접 호출 비용",
        title: "인터페이스를 거치는 호출 비용 재기",
        scene: "bench",
        body: [
          "기록한 실행은 go test -bench로 같은 호출을 직접, 그리고 인터페이스 뒤의 어댑터로 불러 6번씩 쟀습니다(-cpu 1, 중앙값). 거의 일을 하지 않는 메서드는 0.76 ns에서 1.26 ns가 됐고, 가짜 SDK의 Charge는 43.94 ns에서 46.17 ns가 됐습니다. 할당 수는 두 경우 모두 같았습니다.",
          "Go 컴파일러는 구체 타입을 알 수 있는 인터페이스 호출을 직접 호출로 바꿉니다(정적 devirtualization). 그래서 벤치마크는 어댑터를 돌려주는 함수에 go:noinline을 달아 컴파일러가 구체 타입을 보지 못하게 했습니다. 연결 코드에서 인터페이스로 넘겨받은 값과 같은 조건입니다. Apple M4 Pro 한 대의 로컬 실행이므로 숫자는 환경마다 다릅니다.",
        ],
        note: {
          kind: "limit",
          text: "호출 비용보다 큰 문제는 어댑터가 맡는 일의 양입니다. zeta 어댑터는 이름만 바꾸지 않고 Charge 한 번을 승인과 매입 두 호출로 바꿨습니다. 어댑터는 어디까지 맡아야 할까요?",
        },
      },
      {
        keyword: "어댑터의 범위",
        title: "어댑터가 맡을 일과 경계 정하기",
        scene: "boundary",
        body: [
          "GoF는 어댑터가 하는 일의 양이 단순한 이름 바꾸기부터 전혀 다른 연산 집합을 지원하는 것까지 다양하고, 어댑터가 어댑티에 없는 기능을 맡는 경우도 많다고 씁니다. 상태 코드나 금액 단위처럼 모델의 뜻까지 옮겨야 하면, 그 번역을 한곳에 모으는 **부패 방지 계층**을 둡니다.",
          "GoF는 객체 어댑터 하나가 어댑티와 그 하위 클래스 모두와 함께 동작하지만, 어댑티의 동작을 바꾸려면 어댑티를 상속한 하위 클래스를 가리켜야 한다고 적습니다. 어댑터를 거친 객체는 어댑티 인터페이스를 따르지 않으므로, 두 클라이언트가 같은 객체를 다르게 봐야 하면 양방향 어댑터를 씁니다.",
          "어댑터는 SDK를 그 뒤에만 둘 때 효과가 있습니다. 이 항목의 설정 예시는 golangci-lint depguard로 payments 밖의 파일이 SDK를 import하면 오류를 냅니다. 기록한 실행에서 직접 부르는 쪽은 파일 5개가 걸렸고, 어댑터 쪽은 교체 전후 모두 0개였습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Adapter",
        gloss:
          "A structural pattern that converts the interface of a class into another interface clients expect. Also known as Wrapper.",
      },
      {
        term: "Target",
        gloss: "The domain-specific interface the client uses. In the lab, payments.Gateway.",
      },
      {
        term: "Adaptee",
        gloss:
          "The class with an existing interface that needs adapting. In the lab, a payment SDK's client.",
      },
      {
        term: "Object adapter",
        gloss:
          "An adapter that holds the adaptee in a field, instead of inheriting from it, to implement the target.",
      },
      {
        term: "Anti-corruption layer",
        gloss:
          "An isolating layer that translates an outside system's interface and also the meaning of its model into your own domain model.",
        slug: "anti-corruption-layer",
      },
    ],
    chapters: [
      {
        keyword: "Direct SDK calls",
        title: "Checkout code calls the payment SDK itself",
        scene: "direct",
        body: [
          "A shop's checkout code calls a payment SDK for orders, subscription renewals, gift cards and refunds. The easiest path is to take the SDK client as a function argument and call its methods directly.",
          "The recorded runs for this entry built a small Go lab and counted with go/parser. All 5 checkout files imported the acme SDK, with 5 SDK calls.",
        ],
        note: {
          kind: "limit",
          text: "Checkout code is now bound to acme's types and method names. What happens when the shop moves to another payment provider?",
        },
      },
      {
        keyword: "Interface mismatch",
        title: "Swapping the SDK rewrites five checkout files",
        scene: "swapDirect",
        body: [
          "The new zeta SDK splits a payment into Authorize and Capture, and takes the amount as a Money type with its currency. That is a different shape from acme's single CreatePayment.",
          "In the recorded run, swapping the SDK changed all 5 checkout files on the direct side, adding 26 lines and removing 23. SDK calls went from 5 to 8.",
          "GoF explain the same situation with a drawing editor: a toolkit class, TextView, could be reused, but its interface doesn't match the Shape interface the editor requires, so it can't be used as it is.",
        ],
        note: {
          kind: "limit",
          text: "The SDK's interface has become checkout's interface, so when the SDK changes, checkout changes. So what if checkout defined the interface it wants and the SDK were fitted to it?",
        },
      },
      {
        keyword: "Adapter",
        title: "Put an adapter between the SDK and the interface you want",
        scene: "adapter",
        body: [
          "An **adapter** converts the interface of a class into another interface clients expect. GoF call the domain-specific interface the client uses the **target**, and the class with the existing interface that needs adapting the **adaptee**. Clients call operations on the adapter, and the adapter calls the adaptee's operations that carry out the request.",
          "In the lab the target is payments.Gateway, and the Acme struct in payments/acme.go holds an acme client in a field and implements Gateway. Holding the adaptee instead of inheriting from it is the **object adapter**. The wiring code that picks the SDK behind Gateway, wire.go, lives in payments too. Go has no inheritance, and a type with the needed methods implements an interface without declaring it.",
          "The same SDK swap changed 3 files, all in the payments package: acme.go removed, 29 lines of zeta.go added, and two lines of wire.go changed. 0 checkout files changed. That 0 depends on wire.go, which picks the SDK, sitting in payments; on the direct side the same wiring is checkout/wire.go, one of the 5 files that changed.",
        ],
        note: {
          kind: "cost",
          text: "In lines, more changed than on the direct side (+31 -35). There is now a Gateway and an adapter layer, and every payment call goes through the interface once. What does that indirection cost?",
        },
      },
      {
        keyword: "Indirection cost",
        title: "Measure a call through the interface",
        scene: "bench",
        body: [
          "The recorded run used go test -bench to make the same call directly and through the adapter behind the interface, 6 runs each (-cpu 1, median). A method that does almost nothing went from 0.76 ns to 1.26 ns, and Charge on the fake SDK from 43.94 ns to 46.17 ns. The allocation count was the same in both.",
          "The Go compiler replaces an interface call with a direct call where the concrete type is known statically (static devirtualization). So the benchmark marks the function that returns the adapter go:noinline so the compiler can't see the concrete type, the same condition as a value handed in as an interface by wiring code. These are local runs on one Apple M4 Pro, so the numbers differ by machine.",
        ],
        note: {
          kind: "limit",
          text: "The bigger question than call cost is how much the adapter does. The zeta adapter didn't just rename: it turned one Charge into two calls, Authorize and Capture. How far should an adapter go?",
        },
      },
      {
        keyword: "Scope of an adapter",
        title: "Decide what the adapter does and keep its boundary",
        scene: "boundary",
        body: [
          "GoF write that adapters vary in the amount of work they do, from simple renaming to supporting an entirely different set of operations, and that the adapter is often responsible for functionality the adapted class doesn't provide. When the meaning of the model has to move too, like status codes or money units, an **anti-corruption layer** gathers that translation in one place.",
          "GoF note that one object adapter works with the adaptee and all its subclasses, but overriding adaptee behavior means subclassing the adaptee and pointing the adapter at the subclass. An adapted object no longer conforms to the adaptee interface, so when two clients need to see the same object differently, a two-way adapter is used.",
          "An adapter helps only while the SDK stays behind it. This entry's config example uses golangci-lint depguard to fail when a file outside payments imports the SDK. In the recorded run 5 files were flagged on the direct side, and 0 on the adapter side before and after the swap.",
        ],
      },
    ],
  },
};
