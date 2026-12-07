import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/layered-architecture.tsv
// 실행 기록: research/verify/layered-architecture (Node 24, Go 1.26, ESLint 10.15.0,
// golangci-lint 2.15.0; evidence/verify/layered-architecture)
export const guide: PatternGuide = {
  whenToUse: [
    "화면, 규칙, 저장 코드가 한 곳에 섞여 커질 때. Fowler는 표현, 도메인 로직, 데이터 접근으로 나누는 주된 이유로 한 번에 생각할 범위를 줄이는 점을 듭니다. 나눈 경계는 구현을 바꿔 끼우고 테스트를 붙이는 자리도 됩니다.",
    "진입점이 여럿이라 같은 규칙을 여러 곳에서 쓸 때. 규칙을 비즈니스 계층 한 곳에 두면 HTTP와 배치가 같은 코드를 부릅니다. 이 항목의 기록에서 규칙 사본이 둘인 버전은 한쪽만 고치자 1,500점 회원이 HTTP에서 silver, 리포트에서 gold로 갈렸고, 계층 버전은 파일 하나만 고쳐 둘 다 silver가 됐습니다.",
    "팀이 익숙한 구조로 바로 시작해야 할 때. Azure Architecture Center는 N-tier 스타일의 장점으로 대부분의 개발자에게 학습 부담이 적고 기존 애플리케이션 모델에서 자연스럽게 이어진다는 점을 듭니다.",
  ],
  whenNotToUse: [
    "요청 대부분이 CRUD를 그대로 넘길 때. Azure는 중간 계층이 기본 CRUD만 하면 의미 있는 가치 없이 지연과 복잡도만 더한다고 설명합니다. 이 항목의 기록에서 닫힌 계층의 비즈니스 메서드 6개 중 3개가 저장소 호출을 그대로 넘기기만 했습니다.",
    "비즈니스 규칙을 DB 없이 테스트해야 할 때. 전통적인 계층에서는 컴파일 의존이 위에서 아래로 흘러 비즈니스 계층이 데이터 접근 구현에 의존합니다. Microsoft는 이 구조에서 비즈니스 로직 테스트가 테스트 DB를 요구해 어려워지기 쉽다고 설명하고, 의존성 역전으로 방향을 뒤집는 클린 아키텍처를 권합니다.",
    "시스템이 커서 기능별로 나눠야 할 때. Fowler는 최상위를 view, model, data 같은 계층으로 나누는 구성이 작은 시스템에는 괜찮지만, 큰 시스템은 최상위를 도메인 중심 모듈로 나누고 그 안을 계층으로 나누라고 권합니다.",
  ],
  cases: [
    {
      title: "Microsoft .NET: UI, BLL, DAL로 나눈 N-Layer",
      scenario:
        "Microsoft의 ASP.NET Core 아키텍처 가이드는 가장 흔한 계층 구성으로 UI, BLL(비즈니스 로직 계층), DAL(데이터 접근 계층)을 듭니다. UI는 BLL과만 대화하고 DAL을 직접 부르지 않으며, BLL만 DAL을 통해 저장소에 접근합니다. 같은 가이드는 이 구조의 약점으로 BLL이 데이터 접근 구현에 의존하는 점을 들고, 참조 앱 eShopOnWeb은 클린 아키텍처로 구성합니다.",
      sourceLabel: "Microsoft Learn: Common web application architectures",
      sourceUrl:
        "https://learn.microsoft.com/en-us/dotnet/architecture/modern-web-apps-azure/common-web-application-architectures",
    },
    {
      title: "Azure Architecture Center: 닫힌 계층과 열린 계층",
      scenario:
        "Azure의 N-tier 아키텍처 스타일 문서는 위 계층이 아래 계층의 서비스를 쓸 수 있지만 그 반대는 안 된다고 정리합니다. 닫힌 계층에서는 바로 아래 계층만 부르고, 열린 계층에서는 아래의 어느 계층이든 부릅니다. 닫힌 계층은 계층 사이의 의존을 줄이지만, 한 계층이 요청을 넘기기만 하면 불필요한 네트워크 트래픽이 생길 수 있습니다. 물리적인 tier에 대해서는 건너뛰기를 허용하는 방식이 결합을 늘려 변경을 어렵게 한다고 설명합니다.",
      sourceLabel: "Azure Architecture Center: N-tier architecture style",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/n-tier",
    },
    {
      title: "Android: UI 계층, 데이터 계층, 선택적인 도메인 계층",
      scenario:
        "Android 앱 아키텍처 가이드는 화면을 그리는 UI 계층과 비즈니스 로직과 데이터를 가진 데이터 계층, 최소 두 계층을 권합니다. 그 사이의 도메인 계층은 복잡한 로직이나 여러 ViewModel이 다시 쓰는 로직이 있을 때만 두는 선택 계층입니다. 가이드는 그림의 화살표가 클래스 사이의 의존을 뜻한다고 밝히고, 도메인 계층이 데이터 계층 클래스에 의존하는 예를 듭니다.",
      sourceLabel: "Android Developers: Guide to app architecture",
      sourceUrl: "https://developer.android.com/topic/architecture",
    },
    {
      title: "ArchUnit: 테스트로 계층 규칙 검사",
      scenario:
        "Java 라이브러리 ArchUnit은 layeredArchitecture()로 Controller, Service, Persistence 계층을 패키지로 정의하고, Service에는 Controller만, Persistence에는 Service만 접근할 수 있다는 규칙을 단위 테스트로 검사합니다. 규칙을 어기는 의존이 생기면 테스트가 실패합니다. Go의 depguard와 ESLint의 no-restricted-imports도 같은 일을 import 단위로 합니다.",
      sourceLabel: "ArchUnit User Guide: Layer Checks",
      sourceUrl: "https://www.archunit.org/userguide/html/000_Index.html#_layer_checks",
    },
  ],
  alternatives: [
    {
      name: "헥사고날 아키텍처",
      slug: "hexagonal-architecture",
      reason:
        "도메인이 데이터 접근 계층에 의존하는 대신 포트로 의존 방향을 뒤집습니다. 비즈니스 규칙을 DB 없이 테스트할 수 있습니다.",
    },
    {
      name: "클린 아키텍처",
      slug: "clean-architecture",
      reason:
        "둘 다 층을 나누지만 클린 아키텍처는 데이터 접근이 도메인에 의존하도록 방향을 뒤집습니다. Microsoft 가이드는 인터페이스를 애플리케이션 코어에 두고 인프라 계층이 구현하게 합니다.",
    },
    {
      name: "의존성 주입",
      slug: "dependency-injection",
      reason:
        "함께 씁니다. 계층의 구현을 한 곳에서 골라 넣으면 테스트에서 데이터 계층을 가짜로 바꿀 수 있습니다. Microsoft 가이드는 이 조립을 애플리케이션 시작 지점에서 의존성 주입으로 합니다.",
    },
    {
      name: "리포지토리",
      slug: "repository",
      reason:
        "함께 씁니다. 데이터 접근 계층을 구현하는 흔한 방법입니다. Microsoft 가이드는 데이터 접근 구현을 추상화하는 가장 흔한 방법으로 리포지토리 패턴을 듭니다.",
    },
  ],
};
