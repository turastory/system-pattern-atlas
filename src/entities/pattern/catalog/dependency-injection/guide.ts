import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/dependency-injection.tsv
// 실행 기록: research/verify/dependency-injection (Node 24, Go 1.26, TypeScript 6.0.3,
// golangci-lint 2.15.0; evidence/verify/dependency-injection)
export const guide: PatternGuide = {
  origin:
    "Martin Fowler가 2004년 글에서 이 이름을 붙였습니다. 당시 경량 컨테이너들이 내세우던 제어의 역전(Inversion of Control)은 너무 일반적인 말이라 헷갈린다고 보고, 여러 IoC 지지자와 논의해 의존성 주입이라는 이름으로 정했습니다.",
  whenToUse: [
    "테스트에서 DB나 외부 API를 가짜로 바꿔야 할 때. 생성자로 받은 의존은 테스트가 가짜로 넘길 수 있습니다. 이 항목의 기록에서 의존을 직접 만드는 가입 서비스는 인프라 없이 테스트 6개 중 1개만 통과했고, 가짜를 주입한 버전은 6개를 모두 통과했습니다. 한 벌의 중앙값은 직접 만드는 버전에 DB와 메일 API를 띄운 쪽이 16.165ms, 가짜를 주입한 쪽이 0.010ms였습니다.",
    "시간 같은 값을 고정해야 테스트할 수 있을 때. 클래스가 시스템 시계를 직접 읽으면 테스트는 날짜를 정할 수 없습니다. 이 항목의 기록에서 윤일을 넘는 14일 체험 기간 테스트는 인프라를 다 띄워도 의존을 직접 만드는 버전에서만 실패했습니다.",
    "여러 클래스가 같은 구현을 쓰고 그 구현이 바뀔 수 있을 때. 구현을 고르는 일이 조립 지점 한 곳에 모입니다. 이 항목의 기록에서 메일 발송을 아웃박스 테이블로 바꾸자 직접 만드는 버전은 서비스 파일 3개를, 주입 버전은 main.ts 하나를 고쳤습니다.",
  ],
  whenNotToUse: [
    "데이터나 설정 값까지 주입 대상으로 만들 때. Microsoft의 .NET 지침은 사용자의 장바구니 같은 데이터를 서비스 컨테이너에 넣지 말고, 설정은 options 패턴으로 다루라고 권합니다. 주입은 동작을 가진 객체를 바꿔 끼우는 데 씁니다.",
    "생성자 인자가 계속 늘어날 때. 주입은 의존을 드러낼 뿐 줄여 주지 않습니다. Microsoft는 주입받는 의존이 많은 클래스는 책임이 너무 많다는 신호일 수 있으니 책임을 새 클래스로 옮기라고 권합니다.",
    "조립 코드가 몇 줄인 작은 프로그램에 컨테이너를 들일 때. Go 블로그는 큰 애플리케이션에서 의존 그래프가 순서에 민감한 긴 초기화 코드를 만든다는 점을 Wire를 만든 이유로 듭니다. 이 항목의 기록에서 수동 조립은 15줄이었고, 같은 그래프를 실험용 컨테이너로 조립하면 등록 18줄에 컨테이너 26줄이 더 들었습니다.",
  ],
  cases: [
    {
      title: "ASP.NET Core: 내장 컨테이너와 서비스 로케이터 금지",
      scenario:
        "ASP.NET Core는 내장 서비스 컨테이너로 생성자 주입을 합니다. .NET 지침은 서비스 안에서 의존 클래스를 직접 생성하지 말라고 하고, 주입할 수 있는데 GetService를 불러 서비스를 꺼내는 서비스 로케이터 패턴을 피하라고 권합니다. 싱글턴이 scoped 서비스를 붙잡는 잘못된 수명 설정은 scope 검증을 켜면 InvalidOperationException으로 드러납니다.",
      sourceLabel: "Microsoft Learn: Dependency injection guidelines",
      sourceUrl:
        "https://learn.microsoft.com/en-us/dotnet/core/extensions/dependency-injection-guidelines",
    },
    {
      title: "NestJS: 타입으로 찾는 IoC 컨테이너",
      scenario:
        "NestJS는 내장 IoC 컨테이너가 provider 사이의 관계를 관리하고, constructor(private catsService: CatsService)처럼 생성자에 적은 타입으로 의존을 찾아 넣습니다. provider는 @Injectable()을 붙이고 모듈의 providers 배열에 등록합니다. 런타임에 없는 것을 가리키는 의존이 있으면 애플리케이션이 시작할 때 Nest can't resolve dependencies 오류로 멈춥니다.",
      sourceLabel: "NestJS docs: Providers",
      sourceUrl: "https://docs.nestjs.com/providers",
    },
    {
      title: "Go Wire: 컴파일 시점 의존성 주입",
      scenario:
        "Go Cloud 팀의 Wire는 리플렉션이나 서비스 로케이터 대신 코드 생성으로 의존 그래프를 조립합니다. provider는 의존을 받아 값을 만드는 평범한 Go 함수이고, 생성된 injector가 provider를 의존 순서대로 부릅니다. 그래서 의존을 빠뜨리면 런타임이 아니라 컴파일 오류가 됩니다. 저장소는 2025년 8월 25일에 보관 처리되어 더는 유지보수되지 않습니다.",
      sourceLabel: "The Go Blog: Compile-time Dependency Injection With Go Cloud's Wire",
      sourceUrl: "https://go.dev/blog/wire",
    },
    {
      title: "Android: Hilt를 권하는 앱 아키텍처 가이드",
      scenario:
        "Android 앱 아키텍처 가이드는 클래스가 의존을 직접 만들지 않고 선언만 하며 런타임에 다른 클래스가 넣어 주는 의존성 주입과, 레지스트리에서 꺼내 쓰는 서비스 로케이터를 함께 소개합니다. 그중 의존성 주입 패턴과 Hilt 라이브러리를 쓰라고 권하고, Hilt가 의존을 컴파일 시점에 검증한다고 설명합니다.",
      sourceLabel: "Android Developers: Guide to app architecture",
      sourceUrl: "https://developer.android.com/topic/architecture",
    },
  ],
  alternatives: [
    {
      name: "싱글턴",
      slug: "singleton",
      reason:
        "전역 접근 대신 하나만 만든 인스턴스를 주입해 공유하고 테스트에서 바꿔 끼웁니다. Microsoft 지침은 상태를 가진 static 클래스와 전역 상태 대신 싱글턴 수명의 서비스를 쓰라고 권합니다.",
    },
    {
      name: "헥사고날 아키텍처",
      slug: "hexagonal-architecture",
      reason: "함께 씁니다. 포트에 어떤 어댑터를 연결할지 조립 지점에서 주입으로 정합니다.",
    },
    {
      name: "계층형 아키텍처",
      slug: "layered-architecture",
      reason:
        "함께 씁니다. 각 계층의 구현을 조립 지점에서 넣으면 테스트에서 데이터 접근 계층을 가짜로 바꿀 수 있습니다.",
    },
    {
      name: "테스트 대역",
      slug: "test-double",
      reason: "함께 씁니다. 의존을 밖에서 받으므로 테스트에서 가짜 객체로 바꿔 끼우기 쉽습니다.",
    },
    {
      name: "전략",
      slug: "strategy",
      reason: "함께 씁니다. 어떤 전략을 쓸지 생성자 주입으로 정합니다.",
    },
  ],
};
