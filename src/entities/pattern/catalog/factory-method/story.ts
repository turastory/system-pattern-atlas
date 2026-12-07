import type { SceneId } from "@/entities/pattern/catalog/factory-method/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/factory-method.tsv
// 기록한 실행: research/verify/factory-method/run.sh (results.tsv, recordedRuns.ts)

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
        term: "팩토리 메서드",
        gloss:
          "객체를 만드는 인터페이스를 정의하되 어떤 클래스를 만들지는 하위 클래스가 정하게 하는 생성 패턴입니다. 다른 이름은 Virtual Constructor입니다.",
      },
      {
        term: "제품",
        gloss: "팩토리 메서드가 만드는 객체의 인터페이스입니다. lab에서는 mail.Mailer입니다.",
      },
      {
        term: "크리에이터",
        gloss:
          "팩토리 메서드를 선언하고, 제품이 필요할 때 그 메서드를 부르는 쪽입니다. lab에서는 Notifier입니다.",
      },
      {
        term: "매개변수화된 팩토리 메서드",
        gloss: "만들 제품의 종류를 가리키는 매개변수를 받아 여러 종류의 제품을 만드는 변형입니다.",
      },
      {
        term: "추상 팩토리",
        gloss:
          "서로 관련된 객체 묶음을 구체 클래스를 밝히지 않고 만드는 인터페이스를 주는 생성 패턴입니다.",
        slug: "abstract-factory",
      },
    ],
    chapters: [
      {
        keyword: "직접 생성",
        title: "필요한 곳에서 메일 객체를 바로 만들기",
        scene: "direct",
        body: [
          "가게의 알림 코드는 가입 환영, 비밀번호 재설정, 청구서, 주간 요약, 보안 알림 메일을 보냅니다. 가장 쉬운 길은 보내는 함수마다 smtp.Mailer 구조체 리터럴로 메일 객체를 만드는 것입니다.",
          "이 항목의 기록은 Go로 작은 lab을 만들고 go/parser로 셌습니다. 서비스 파일 5개에 smtp.Mailer를 만드는 리터럴이 5곳 있었습니다.",
        ],
        note: {
          kind: "limit",
          text: "서비스 코드가 메일 객체의 구체 타입과 필드 목록에 묶였습니다. 만드는 방법이 바뀌면 어떻게 될까요?",
        },
      },
      {
        keyword: "생성 변경의 파급",
        title: "필수 필드 하나에 다섯 곳을 고치기",
        scene: "field",
        body: [
          "멈춘 메일 서버가 요청을 붙잡지 않도록 smtp.Mailer에 필수 필드 Timeout을 더했습니다. 기록한 실행에서 바뀐 코드 파일은 7개였고 그중 서비스 파일이 5개였습니다.",
          "Go 구조체 리터럴은 키를 붙인 필드를 빠뜨려도 되고, 빠진 필드는 0값이 됩니다. invoice.go 하나에서 Timeout을 빠뜨린 상태는 go vet과 go build를 통과했고, 테스트에서 TestSendInvoice만 smtp: Timeout must be positive 오류로 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "만드는 코드가 다섯 곳에 흩어져 있으면 바꿀 때마다 다섯 곳을 맞춰야 하고, 하나를 놓쳐도 컴파일러는 알려 주지 않습니다. 만드는 일을 한곳에 맡기면 어떨까요?",
        },
      },
      {
        keyword: "팩토리 메서드",
        title: "만드는 일을 한 메서드에 맡기기",
        scene: "factory",
        body: [
          "**팩토리 메서드**는 객체를 만드는 인터페이스를 정의하되, 어떤 클래스를 만들지는 하위 클래스가 정하게 합니다. GoF는 만들어지는 객체의 인터페이스를 **제품**, 팩토리 메서드를 선언하고 부르는 쪽을 **크리에이터**라고 부릅니다. 크리에이터는 하위 클래스가 팩토리 메서드를 정의해 알맞은 구체 제품을 돌려주는 데 기댑니다.",
          "Go에는 상속이 없어서 lab은 이 구조를 함수로 씁니다. 서비스는 Notifier의 NewMailer 필드에 둔 함수로 메일 객체를 얻고, 운영 코드는 그 자리에 mail.New를 넣습니다. mail.New는 mail.Mailer 인터페이스를 돌려줍니다. Effective Go는 타입이 인터페이스 구현만을 위해 있으면 생성자가 인터페이스 값을 돌려주라고 합니다.",
          "같은 Timeout 추가에서 바뀐 코드 파일은 3개였고 서비스 파일은 0개였습니다. mail.go에서는 한 줄이 바뀌었습니다.",
        ],
        note: {
          kind: "cost",
          text: "서비스는 이제 mail.Mailer 인터페이스만 보고, 구체 타입은 mail 패키지 안에만 남습니다. 그렇다면 메일을 보내는 방식이 하나 더 생기면 어디가 바뀔까요?",
        },
      },
      {
        keyword: "새 제품 추가",
        title: "메일 공급자를 하나 더 붙이기",
        scene: "product",
        body: [
          "HTTP 메일 API로 보내는 sendapi.Mailer를 더하고, 설정 MailProvider로 고르게 했습니다. 기록한 실행에서 직접 만드는 쪽은 서비스 파일 5개마다 분기가 생겨 메일 객체를 만드는 곳이 5곳에서 10곳이 됐습니다.",
          "팩토리 쪽은 mail.go에 4줄을 더했고 서비스 파일은 0개가 바뀌었습니다. 이 형태가 **매개변수화된 팩토리 메서드**입니다. GoF는 팩토리 메서드가 만들 객체의 종류를 가리키는 매개변수를 받고, 만드는 객체는 모두 제품 인터페이스를 공유한다고 설명합니다.",
          "제품이 여러 종류이고 한 묶음으로 어울려야 한다면, 그 묶음을 만드는 객체를 따로 두는 **추상 팩토리**를 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "직접 만드는 쪽은 서비스마다 새 분기가 생겨, 그 분기를 시험하는 테스트도 서비스마다 필요했습니다. 테스트에서 진짜 메일 객체 대신 다른 것을 넣을 수는 없을까요?",
        },
      },
      {
        keyword: "테스트 대역",
        title: "테스트에서 만들 객체 바꿔 끼우기",
        scene: "test",
        body: [
          "직접 만드는 서비스는 함수 안에서 smtp.Mailer를 만듭니다. 테스트가 보낸 내용을 확인하려면 진짜 TCP 리스너를 열어야 했고, 기록에서 서비스 테스트 5개가 모두 리스너를 열었습니다.",
          "팩토리 메서드를 필드로 둔 쪽은 테스트가 가짜 Mailer를 돌려주는 함수를 넣습니다. 테스트 6개 중 리스너가 필요한 것은 0개였습니다. GoF는 클래스 안에서 팩토리 메서드로 객체를 만드는 편이 직접 만드는 것보다 항상 유연하고, 하위 클래스가 확장된 객체를 끼울 훅이 된다고 씁니다.",
        ],
        note: {
          kind: "cost",
          text: "서비스는 이제 함수 값을 거쳐 메일 객체를 얻습니다. 컴파일러가 이 호출을 인라인할 수 없으면 무엇이 달라질까요?",
        },
      },
      {
        keyword: "생성 비용과 경계",
        title: "필드에 둔 팩토리의 비용 재고 경계 지키기",
        scene: "bench",
        body: [
          "기록한 실행은 go test -bench로 세 경우를 6번씩 쟀습니다(-cpu 1, 중앙값). 리터럴은 1.85 ns, 팩토리 함수를 바로 부르면 1.75 ns였고 둘 다 할당이 0회였습니다. 컴파일러가 팩토리 함수를 인라인하고 인터페이스 호출을 직접 호출로 바꿨습니다. 필드에 둔 팩토리를 부르면 15.84 ns였고 호출마다 48 B를 1회 할당했습니다. Apple M4 Pro 한 대의 로컬 실행이므로 숫자는 환경마다 다릅니다.",
          "팩토리는 유일한 생성 장소로 남을 때 효과가 있습니다. 이 항목의 설정 예시는 golangci-lint depguard로 mail 패키지 밖에서 구체 Mailer 패키지를 import하면 오류를 내고, exhaustruct_v5로 제품 리터럴이 모든 필드를 채우는지 봅니다. 기록에서 invoice.go를 빠뜨린 상태는 depguard 5건, exhaustruct_v5 1건이 걸렸고, 팩토리 쪽은 두 변경 뒤 모두 0건이었습니다.",
          "GoF는 특정 제품 하나를 만들려고 크리에이터를 상속해야 할 수 있다는 점을 잠재적 단점으로 듭니다. lab에서는 그 상속 대신 함수 하나를 필드에 넣었습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Factory Method",
        gloss:
          "A creational pattern that defines an interface for creating an object but lets subclasses decide which class to instantiate. Also known as Virtual Constructor.",
      },
      {
        term: "Product",
        gloss: "The interface of the objects the factory method creates. In the lab, mail.Mailer.",
      },
      {
        term: "Creator",
        gloss:
          "The side that declares the factory method and calls it when it needs a product. In the lab, Notifier.",
      },
      {
        term: "Parameterized factory method",
        gloss:
          "A variation that takes a parameter identifying the kind of product, so one factory method creates several kinds.",
      },
      {
        term: "Abstract Factory",
        gloss:
          "A creational pattern that provides an interface for creating families of related objects without specifying their concrete classes.",
        slug: "abstract-factory",
      },
    ],
    chapters: [
      {
        keyword: "Direct construction",
        title: "Build the mail object where it's needed",
        scene: "direct",
        body: [
          "A shop's notification code sends welcome, password reset, invoice, weekly digest and security alert mails. The easiest path is a smtp.Mailer struct literal in every function that sends.",
          "The recorded runs for this entry built a small Go lab and counted with go/parser. 5 service files held 5 literals that build smtp.Mailer.",
        ],
        note: {
          kind: "limit",
          text: "Service code is now bound to the mail object's concrete type and its list of fields. What happens when the way it's built changes?",
        },
      },
      {
        keyword: "Ripple of a construction change",
        title: "One required field, five places to fix",
        scene: "field",
        body: [
          "A required Timeout field was added to smtp.Mailer so a stuck mail server can't hold a request. In the recorded run 7 code files changed, 5 of them service files.",
          "A Go struct literal may leave out keyed fields, and the omitted fields get their zero value. With Timeout left out in invoice.go alone, go vet and go build passed, and only TestSendInvoice failed with smtp: Timeout must be positive.",
        ],
        note: {
          kind: "limit",
          text: "With construction spread over five places, every change has to reach all five, and the compiler doesn't say when one is missed. So what if construction were handed to one place?",
        },
      },
      {
        keyword: "Factory Method",
        title: "Hand construction to one method",
        scene: "factory",
        body: [
          "A **factory method** defines an interface for creating an object but lets subclasses decide which class to instantiate. GoF call the interface of the created objects the **product**, and the side that declares and calls the factory method the **creator**. The creator relies on its subclasses to define the factory method so that it returns the right concrete product.",
          "Go has no inheritance, so the lab writes this with a function. The services get a mail object from the function in Notifier's NewMailer field, and production code puts mail.New there. mail.New returns the mail.Mailer interface. Effective Go says that when a type exists only to implement an interface, the constructor should return an interface value.",
          "The same Timeout change touched 3 code files and 0 service files. One line changed in mail.go.",
        ],
        note: {
          kind: "cost",
          text: "The services now see only the mail.Mailer interface, and the concrete types stay inside the mail package. So when a second way of sending mail appears, what changes?",
        },
      },
      {
        keyword: "Adding a product",
        title: "Add a second mail provider",
        scene: "product",
        body: [
          "sendapi.Mailer, which sends through an HTTP mail API, was added and picked with the MailProvider setting. In the recorded run every one of the 5 service files on the direct side gained a branch, and the places that build a mail object went from 5 to 10.",
          "On the factory side mail.go gained 4 lines and 0 service files changed. This is a **parameterized factory method**: GoF describe a factory method that takes a parameter identifying the kind of object to create, where all the objects it creates share the product interface.",
          "When there are several kinds of product that must fit together as a family, an **abstract factory** puts the creation of that family in its own object.",
        ],
        note: {
          kind: "limit",
          text: "On the direct side every service gained a branch, and each branch needed a test of its own. Could a test put something else in place of the real mail object?",
        },
      },
      {
        keyword: "Test double",
        title: "Swap the created object in tests",
        scene: "test",
        body: [
          "A service that builds smtp.Mailer inside the function leaves a test one way to check what it sent: open a real TCP listener. In the recorded run all 5 service tests opened one.",
          "With the factory method in a field, a test puts in a function that returns a fake Mailer. 0 of 6 tests needed a listener. GoF write that creating objects inside a class with a factory method is always more flexible than creating an object directly, and gives subclasses a hook for providing an extended version of an object.",
        ],
        note: {
          kind: "cost",
          text: "The services now get the mail object through a function value. What changes when the compiler can't inline that call?",
        },
      },
      {
        keyword: "Cost and boundary",
        title: "Measure the factory in a field and keep the boundary",
        scene: "bench",
        body: [
          "The recorded run used go test -bench on three cases, 6 runs each (-cpu 1, median). The literal took 1.85 ns and a direct call to the factory function 1.75 ns, both with 0 allocations: the compiler inlined the factory function and turned the interface call into a direct call. Calling the factory held in a field took 15.84 ns and allocated 48 B once per call. These are local runs on one Apple M4 Pro, so the numbers differ by machine.",
          "A factory helps only while it stays the one place that builds the product. This entry's config example uses golangci-lint depguard to fail when a file outside the mail package imports a concrete mailer package, and exhaustruct_v5 to check that product literals set every field. In the recorded run the state with invoice.go missed had 5 depguard issues and 1 exhaustruct_v5 issue, and the factory side had 0 after both changes.",
          "GoF name a potential disadvantage: clients might have to subclass the Creator just to create a particular product. In the lab one function in a field takes the place of that subclass.",
        ],
      },
    ],
  },
};
