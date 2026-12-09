import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/clean-architecture.tsv
// 기록한 실행: research/verify/clean-architecture/run.sh (go1.26.0, golangci-lint 2.15.0, 한 머신)
export const guide: PatternGuide = {
  origin:
    "Robert C. Martin이 2012년 블로그 글 The Clean Architecture에서 헥사고날, Onion, Screaming, DCI, BCE를 하나의 동심원 그림으로 묶으며 붙인 이름입니다.",
  whenToUse: [
    "업무 규칙이 오래 살고 웹이나 DB는 바뀔 수 있을 때. Martin은 이 구조가 프레임워크, UI, DB, 외부 기관에서 독립된 시스템을 만든다고 적고, 웹 UI를 콘솔 UI로 바꿔도 업무 규칙은 바뀌지 않는다는 예를 듭니다.",
    "업무 규칙을 UI, DB, 웹 서버 없이 테스트해야 할 때. Microsoft는 Application Core가 Infrastructure에 의존하지 않아 이 층의 자동 단위 테스트를 쓰기 쉽다고 적습니다. 이 항목의 기록에서 usecase 패키지는 메모리 gateway와 스파이 presenter로 테스트했습니다.",
    "여러 사람이 오래 손대는 코드베이스에서 경계를 도구로 지킬 수 있을 때. 이 항목의 golangci.yml은 depguard로 바깥을 향하는 import를 막고, 기록에서 go build가 통과시킨 위반 2건을 잡았습니다. ardalis 템플릿은 크고 오래 가는 애플리케이션에 여러 프로젝트 템플릿을 권합니다.",
  ],
  whenNotToUse: [
    "단순한 CRUD 화면이 대부분일 때. 경계마다 요청 모델, 응답 모델, 행, 뷰와 매퍼가 생깁니다. 이 항목의 기록에서 할 일 만들기 흐름 하나의 타입 선언이 2개에서 14개로, 줄이 98줄에서 228줄로 늘었습니다.",
    "MVP처럼 구조가 아직 정해지지 않았을 때. ardalis는 MVP와 작은 애플리케이션에 한 프로젝트를 세로 조각으로 나누고 NsDepCop으로 경계만 지키는 최소 템플릿을 권합니다.",
    "원 네 개를 그대로 지키는 것이 목적이 될 때. Martin은 원은 도식일 뿐이고 꼭 네 개일 필요는 없지만, 의존 규칙은 언제나 적용된다고 적습니다.",
  ],
  cases: [
    {
      title: "Microsoft eShopOnWeb",
      scenario:
        "ASP.NET Core 참조 애플리케이션을 세 프로젝트로 나눕니다. Application Core, Infrastructure, UI 프로젝트입니다. Core가 인터페이스를 정의하고 Infrastructure가 구현하며, 시작 시점의 조립 지점에서 의존성 주입으로 연결합니다.",
      sourceLabel: "Microsoft Learn: Common web application architectures",
      sourceUrl:
        "https://learn.microsoft.com/en-us/dotnet/architecture/modern-web-apps-azure/common-web-application-architectures",
    },
    {
      title: "ardalis CleanArchitecture 템플릿",
      scenario:
        "도메인 모델을 가운데 두는 dotnet new 템플릿입니다. ASP.NET Core 애플리케이션용이고, 의존이 안쪽을 향합니다. 큰 애플리케이션용 Core, UseCases, Infrastructure, Web 여러 프로젝트 템플릿과, NsDepCop으로 층 경계를 강제하는 한 프로젝트 템플릿을 함께 냅니다.",
      sourceLabel: "GitHub: ardalis/CleanArchitecture README",
      sourceUrl: "https://github.com/ardalis/CleanArchitecture",
    },
    {
      title: "go-clean-arch",
      scenario:
        "Martin의 규칙을 Go로 옮긴 예제 프로젝트입니다. Models, Repository, Usecase, Delivery 네 층으로 나눕니다. 최신 버전은 인터페이스를 쓰는 쪽 패키지에 선언합니다.",
      sourceLabel: "GitHub: bxcodec/go-clean-arch README",
      sourceUrl: "https://github.com/bxcodec/go-clean-arch",
    },
  ],
  alternatives: [
    {
      name: "헥사고날 아키텍처",
      slug: "hexagonal-architecture",
      reason:
        "안쪽과 바깥쪽 두 겹만 두고 포트와 어댑터로 만납니다. Martin은 헥사고날 아키텍처를 클린 아키텍처가 묶은 생각 중 하나로 꼽고, Microsoft는 같은 구조가 헥사고날, Ports-and-Adapters, Onion, Clean으로 불려 왔다고 적습니다.",
    },
    {
      name: "계층형 아키텍처",
      slug: "layered-architecture",
      reason:
        "층을 나누는 점은 같지만 비즈니스 로직이 데이터 접근 층에 의존합니다. Microsoft는 이 때문에 비즈니스 로직을 테스트하려면 테스트 DB가 필요한 경우가 많고, 의존성 역전 원칙으로 이 문제를 푼다고 적습니다.",
    },
    {
      name: "SOLID 원칙",
      slug: "solid",
      reason:
        "의존 규칙은 그중 의존성 역전 원칙에 기댑니다. Martin은 원의 경계를 넘는 호출을 의존성 역전 원칙으로 풀어, 소스 의존이 호출 흐름과 반대로 향하게 한다고 적습니다.",
    },
  ],
};
