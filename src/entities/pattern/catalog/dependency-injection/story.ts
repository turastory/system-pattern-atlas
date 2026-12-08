import type { SceneId } from "@/entities/pattern/catalog/dependency-injection/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/dependency-injection.tsv
// 기록한 실행: research/verify/dependency-injection/run.sh (results.tsv, recordedRuns.ts)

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
        term: "숨은 의존",
        gloss:
          "클래스가 안에서 직접 만들거나 전역에서 꺼내 써서 생성자 시그니처에 드러나지 않는 의존입니다.",
      },
      {
        term: "생성자 주입",
        gloss: "클래스가 필요한 객체를 생성자 인자로 받고 스스로 만들지 않는 방식입니다.",
      },
      {
        term: "테스트 대역",
        gloss: "테스트에서 실제 의존 대신 끼워 넣는 가짜 객체입니다.",
        slug: "test-double",
      },
      {
        term: "조립 지점",
        gloss:
          "구현을 고르고 객체 그래프를 만드는 앱의 한 곳입니다. 컴포지션 루트(composition root)라고도 부릅니다.",
      },
      {
        term: "DI 컨테이너",
        gloss: "등록된 생성 방법으로 의존 그래프를 대신 만들어 주는 라이브러리입니다.",
      },
      {
        term: "서비스 로케이터",
        gloss: "클래스가 실행 중에 필요한 서비스를 요청해 꺼내 가는 공용 레지스트리입니다.",
      },
    ],
    chapters: [
      {
        keyword: "숨은 의존",
        title: "클래스 안에서 의존 객체를 직접 만들기",
        scene: "hidden",
        body: [
          "가장 단순한 가입 서비스는 필요한 것을 스스로 만듭니다. 생성자 없이 new SqliteUserStore()와 new HttpMailer()로 저장소와 메일 클라이언트를 만들고, 주소는 환경 변수에서 읽고, 시각은 Date.now()로 얻습니다. 바깥에서 보면 이 클래스가 무엇에 기대는지 드러나지 않는 **숨은 의존**입니다. Microsoft의 .NET 지침은 서비스 안에서 의존 클래스를 직접 생성하면 코드가 특정 구현에 묶인다고 설명합니다.",
          "같은 테스트 6개를 돌렸습니다. Node 24로 한 머신에서 돌린 로컬 실행입니다. 기록한 실행에서 DB 파일과 메일 API가 없으면 잘못된 이메일을 거절하는 테스트 하나만 통과했고, 나머지 5개는 SQLite 오류로 실패했습니다. DB와 메일 API를 띄워도 5개만 통과했습니다. 윤일을 넘는 14일 체험 기간 테스트는 가입 시각을 2024-02-20으로 정할 방법이 없었습니다. Go로 같은 구조를 짰을 때도 결과는 1개, 5개였습니다.",
        ],
        note: {
          kind: "limit",
          text: "테스트가 인프라를 요구하고, 시계처럼 바꿀 수 없는 의존은 테스트할 길이 없습니다. 그렇다면 클래스가 의존을 만들지 않고 밖에서 받으면 어떨까요?",
        },
      },
      {
        keyword: "생성자 주입",
        title: "생성자로 의존을 받기",
        scene: "injected",
        body: [
          "**생성자 주입**은 클래스가 필요한 객체를 생성자 인자로 받게 합니다. Fowler는 2004년 글에서 IoC 지지자들과 논의해 이 패턴에 의존성 주입이라는 이름을 붙였고, 특별한 문제가 없으면 생성자 주입을 쓰라고 권합니다. Android 가이드는 클래스가 의존을 직접 만들지 않고 선언만 하며, 런타임에 다른 클래스가 넣어 준다고 설명합니다. Go에서는 인터페이스가 암묵적으로 만족되므로 테스트의 가짜 타입은 메서드만 맞추면 됩니다.",
          "SignupService는 이제 store, mailer, clock을 받습니다. 테스트는 메모리 저장소, 보낸 메일을 기록하는 메일러, 2024-02-20에 멈춘 시계 같은 **테스트 대역**을 넘깁니다. 기록한 실행에서 가짜를 주입한 테스트는 인프라 없이 6개 모두 통과했고, 30번 돌린 한 벌의 중앙값은 0.010ms였습니다. 실제 SQLite와 메일 API를 주입해도 6개가 통과했고 중앙값은 10.152ms였습니다. Go 버전도 6개가 통과했습니다.",
        ],
        note: {
          kind: "cost",
          text: "클래스는 의존을 만들지 않지만, 누군가는 실제 구현을 골라 만들어 넘겨야 합니다. 그렇다면 그 일은 어디서 할까요?",
        },
      },
      {
        keyword: "조립 지점",
        title: "구현 고르기를 한 곳에 모으기",
        scene: "root",
        body: [
          "**조립 지점**은 구현을 고르고 객체 그래프를 만드는 앱의 한 곳입니다. Mark Seemann은 이곳을 가능하면 하나만 두고 앱의 진입점에 최대한 가깝게 두라고 설명합니다. Microsoft 가이드에서는 Program.cs가 구현 타입을 인터페이스에 연결하는 조립 지점입니다.",
          "이 장면은 가입, 비밀번호 재설정, 초대 서비스가 같은 메일러를 씁니다. 기록한 실행에서 메일 발송을 메일 API 대신 아웃박스 테이블로 바꾸자, 의존을 직접 만드는 버전은 new HttpMailer()가 있던 서비스 파일 3개를 12줄 고쳤습니다. 주입 버전은 main.ts 하나를 5줄 고쳤습니다. 두 버전 모두 새 메일러 파일을 하나 더했고, 가입 한 번에 아웃박스 행이 1개 생겼습니다.",
        ],
        note: {
          kind: "limit",
          text: "서비스가 늘면 조립 코드도 길어지고 생성 순서도 맞춰야 합니다. Go 블로그는 큰 애플리케이션에서 이 초기화 코드를 고치는 일이 지루하고 느리다고 설명합니다. 그렇다면 조립을 라이브러리에 맡기면 어떨까요?",
        },
      },
      {
        keyword: "DI 컨테이너",
        title: "컨테이너가 조립하게 하기",
        scene: "container",
        body: [
          "**DI 컨테이너**는 등록된 생성 방법으로 의존 그래프를 대신 만듭니다. NestJS는 생성자에 적은 타입으로 provider를 찾아 넣고, 찾을 수 없으면 애플리케이션이 시작할 때 Nest can't resolve dependencies 오류로 멈춥니다. Go의 Wire는 반대로 코드를 생성해 조립하므로 빠뜨린 의존이 컴파일 오류가 됩니다. Go 블로그는 런타임 주입이 의존 그래프가 복잡할 때 따라가고 디버깅하기 어렵다고 설명합니다.",
          "기록한 실행에서 초대 서비스에 서명 링크를 만드는 LinkSigner를 새 의존으로 더하고 등록은 빠뜨렸습니다. 수동 조립은 tsc가 main.ts에서 TS2554 오류 1개로 잡았고, Go도 go build가 not enough arguments로 멈췄습니다. 문자열 토큰으로 찾는 실험용 최소 컨테이너에서는 tsc 오류가 0개였고, 앱이 시작하며 모든 등록을 만들어 볼 때 no provider for linkSigner로 멈췄습니다.",
        ],
        note: {
          kind: "cost",
          text: "생성 순서는 컨테이너가 맞추지만, 런타임 컨테이너에서는 빠뜨린 의존이 컴파일이 아니라 시작할 때 드러납니다. 그렇다면 클래스가 컨테이너에 직접 물어 꺼내 쓰면 어떻게 될까요?",
        },
      },
      {
        keyword: "서비스 로케이터",
        title: "필요할 때 로케이터에서 꺼내기",
        scene: "locator",
        body: [
          "**서비스 로케이터**는 앱에 필요한 서비스를 모두 얻어 올 수 있는 객체입니다. Fowler는 로케이터를 쓰면 클래스가 로케이터에 메시지를 보내 서비스를 명시적으로 요청하고, 서비스를 쓰는 모든 곳이 로케이터에 의존한다는 점을 주입과의 차이로 듭니다. Microsoft의 .NET 지침은 주입할 수 있는데 GetService로 서비스를 꺼내는 서비스 로케이터 패턴을 피하라고 권합니다.",
          "기록한 실행에서 같은 초대 서비스를 로케이터로 짜자 생성자에는 아무 의존도 보이지 않았습니다. tsc 오류는 0개였고 앱도 정상으로 시작했습니다. 요청 5개를 처리한 뒤 6번째 요청, 곧 첫 초대 요청에서 no service registered for linkSigner로 실패했습니다. Fowler는 둘 중 무엇을 고르느냐보다 서비스를 설정하는 일과 쓰는 일을 나누는 원칙이 더 중요하다고 정리합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Hidden dependency",
        gloss:
          "A dependency a class builds inside itself or takes from a global, so its constructor signature does not show it.",
      },
      {
        term: "Constructor injection",
        gloss: "A class takes the objects it needs as constructor arguments and never builds them.",
      },
      {
        term: "Test double",
        gloss: "A fake object a test puts in place of a real dependency.",
        slug: "test-double",
      },
      {
        term: "Composition root",
        gloss: "The one place in an app that picks implementations and builds the object graph.",
      },
      {
        term: "DI container",
        gloss:
          "A library that builds the dependency graph from registered ways to create each part.",
      },
      {
        term: "Service locator",
        gloss: "A shared registry that classes ask for the services they need while they run.",
      },
    ],
    chapters: [
      {
        keyword: "Hidden dependency",
        title: "Build dependencies inside the class",
        scene: "hidden",
        body: [
          "The simplest signup service builds what it needs. With no constructor, it creates its store and mail client with new SqliteUserStore() and new HttpMailer(), reads their addresses from environment variables, and gets the time from Date.now(). From outside, nothing shows what the class relies on: these are **hidden dependencies**. Microsoft's .NET guidelines say direct instantiation of dependent classes within services couples the code to a particular implementation.",
          "The same six tests ran on it: local runs on one machine with Node 24. In the recorded run, with no database file and no mail API, only the test that rejects an invalid email passed; the other 5 failed with a SQLite error. With the database and the mail API up, 5 passed. The test of a 14-day trial across a leap day had no way to set the signup time to 2024-02-20. The same structure in Go gave 1 and 5 as well.",
        ],
        note: {
          kind: "limit",
          text: "Tests need the infrastructure, and a dependency that cannot be replaced, such as the clock, cannot be tested at all. So what if the class took its dependencies from outside instead of building them?",
        },
      },
      {
        keyword: "Constructor injection",
        title: "Take dependencies in the constructor",
        scene: "injected",
        body: [
          "With **constructor injection** a class takes the objects it needs as constructor arguments. In his 2004 article Fowler, after discussion with IoC advocates, named the pattern Dependency Injection, and suggests following constructor injection unless you run into one of its specific problems. Android's guide says dependency injection lets classes define their dependencies without constructing them, and at runtime another class provides them. In Go, interfaces are satisfied implicitly, so a test's fake type only needs the right methods.",
          "SignupService now takes a store, a mailer and a clock. Tests pass **test doubles**: an in-memory store, a mailer that records what it sent, a clock stopped at 2024-02-20. In the recorded run, tests with fakes injected passed all 6 with no infrastructure, and the median of 30 runs of the set was 0.010 ms. With the real SQLite store and mail API injected, 6 passed too, with a median of 10.152 ms. The Go version passed 6 as well.",
        ],
        note: {
          kind: "cost",
          text: "The class no longer builds its dependencies, but something still has to pick the real implementations and build them. So where does that happen?",
        },
      },
      {
        keyword: "Composition root",
        title: "Pick implementations in one place",
        scene: "root",
        body: [
          "A **composition root** is the one place in an app that picks implementations and builds the object graph. Mark Seemann describes it as a preferably unique location, as close as possible to the application's entry point. In Microsoft's guide, Program.cs is the composition root that wires implementation types to interfaces.",
          "In this scene the signup, password reset and invite services share a mailer. In the recorded run, sending mail to an outbox table instead of the mail API edited the 3 service files that had new HttpMailer() in the version that builds its own dependencies, 12 lines in all. The injected version edited main.ts only, 5 lines. Both added one new mailer file, and one signup left one row in the outbox.",
        ],
        note: {
          kind: "limit",
          text: "As services grow, so does the wiring code, and the build order has to be kept right. The Go blog says making changes to initialization code in applications with large dependency graphs is tedious and slow. So what if a library did the wiring?",
        },
      },
      {
        keyword: "DI container",
        title: "Let a container do the wiring",
        scene: "container",
        body: [
          "A **DI container** builds the dependency graph from the ways to create each part that were registered with it. NestJS finds providers by the types in a constructor, and when it cannot resolve one, the application fails at startup with a Nest can't resolve dependencies error. Go's Wire goes the other way and generates the wiring code, so a forgotten dependency becomes a compile-time error. The Go blog says runtime dependency injection can be hard to follow and debug when the dependency graph gets complex.",
          "In the recorded run, the invite service gained a new dependency, a LinkSigner that signs the link, and its registration was left out. With manual wiring tsc caught it as 1 TS2554 error in main.ts, and in Go go build stopped with not enough arguments. With the lab's minimal container, which finds parts by string tokens, tsc reported 0 errors, and the app stopped at startup with no provider for linkSigner when it built every registration.",
        ],
        note: {
          kind: "cost",
          text: "The container works out the build order, but with a runtime container a missing dependency shows up at startup instead of at compile time. So what happens if classes ask the container for what they need directly?",
        },
      },
      {
        keyword: "Service locator",
        title: "Fetch from a locator when needed",
        scene: "locator",
        body: [
          "A **service locator** is an object that knows how to get hold of all of the services an application might need. Fowler puts the difference from injection this way: with a service locator the application class asks for the service explicitly by a message to the locator, and every user of a service has a dependency on the locator. Microsoft's .NET guidelines say to avoid the service locator pattern, for example calling GetService when you can use DI instead.",
          "In the recorded run, the same invite service written against a locator showed no dependency in its constructor at all. tsc reported 0 errors and the app started normally. After 5 requests, the 6th, the first invite, failed with no service registered for linkSigner. Fowler concludes that the choice between the two matters less than the principle of separating service configuration from the use of services.",
        ],
      },
    ],
  },
};
