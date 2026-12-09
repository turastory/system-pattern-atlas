import type { RetestName } from "@/entities/pattern/catalog/clean-architecture/recordedRuns";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/clean-architecture.tsv
// 기록한 실행: research/verify/clean-architecture/ (site/evidence/verify/clean-architecture/)
// go1.26.0과 golangci-lint 2.15.0으로 한 머신에서 돌린 결과입니다.

export type CleanSceneSpec =
  /** Web, service and storage stacked; one file edited, the packages that reran light up. */
  | { readonly kind: "layered"; readonly run: RetestName; readonly runMs: number }
  /** The four circles; one file edited, the packages that reran light up. */
  | { readonly kind: "rings"; readonly run: RetestName; readonly runMs: number }
  /** The four circles with imports pointing in and one request's calls flowing out. */
  | { readonly kind: "flow"; readonly runMs: number }
  /** go build and golangci-lint on the two violating copies. */
  | { readonly kind: "lint"; readonly runMs: number }
  /** Types, mappers, lines and files of the flow in both variants. */
  | { readonly kind: "cost"; readonly runMs: number };

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: CleanSceneSpec;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const sceneRunMs = (scene: CleanSceneSpec) => scene.runMs;
export const HOLD_MS = 2_000;

export const SCENES = {
  layered: { kind: "layered", run: "layeredStorage", runMs: 4_000 },
  rings: { kind: "rings", run: "cleanGateway", runMs: 4_000 },
  flow: { kind: "flow", runMs: 5_000 },
  lint: { kind: "lint", runMs: 5_000 },
  cost: { kind: "cost", runMs: 4_000 },
} as const satisfies Record<string, CleanSceneSpec>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "계층형 아키텍처",
        gloss:
          "표현, 비즈니스 로직, 데이터 접근을 층으로 쌓고 위층이 아래층에 의존하는 구조입니다.",
        slug: "layered-architecture",
      },
      {
        term: "의존 규칙",
        gloss: "소스 코드 의존은 바깥 원에서 안쪽 원으로만 향해야 한다는 규칙입니다.",
      },
      {
        term: "헥사고날 아키텍처",
        gloss: "도메인을 가운데 두고 바깥과는 포트와 어댑터로만 만나는 구조입니다.",
        slug: "hexagonal-architecture",
      },
      {
        term: "의존성 역전",
        gloss:
          "안쪽이 인터페이스를 선언하고 바깥이 구현해, 소스 의존이 호출 흐름과 반대로 향하게 하는 방법입니다.",
      },
      {
        term: "depguard",
        gloss: "파일마다 import할 수 있는 패키지를 정하는 golangci-lint 린터입니다.",
      },
      {
        term: "경계를 넘는 데이터",
        gloss:
          "원 사이를 오가는 값으로, 엔티티나 DB 행이 아니라 안쪽 원에 맞춘 단순한 구조체입니다.",
      },
    ],
    chapters: [
      {
        keyword: "계층형 아키텍처",
        title: "웹, 서비스, 저장소를 위에서 아래로 쌓기",
        scene: SCENES.layered,
        body: [
          "흔한 **계층형 아키텍처**는 UI, 비즈니스 로직, 데이터 접근을 층으로 나눕니다. Microsoft는 이 구조에서 컴파일 의존이 위에서 아래로 흘러, 가장 중요한 로직이 데이터 접근 세부와 DB의 존재에 의존하고, 비즈니스 로직을 테스트하려면 테스트 DB가 필요한 경우가 많다고 적습니다.",
          "이 항목의 기록은 할 일 만들기 흐름 하나를 Go 패키지로 두 번 짰습니다. 계층형 버전은 web, service, storage 세 패키지이고, service가 storage를 import하며 storage의 행 타입을 모든 층이 씁니다. storage 파일의 권한 상수 하나를 바꾸고 go test ./...를 다시 돌리자 세 패키지 모두 테스트가 다시 돌았습니다.",
        ],
        note: {
          kind: "limit",
          text: "업무 규칙이 저장소 세부에 묶여 있어, 저장소를 바꾸면 규칙 패키지의 테스트도 다시 돕니다. 그렇다면 의존 방향을 뒤집어 세부가 규칙에 의존하게 하면 어떨까요?",
        },
      },
      {
        keyword: "의존 규칙",
        title: "소스 의존을 안쪽으로만 향하게 하기",
        scene: SCENES.rings,
        body: [
          "Robert C. Martin은 2012년 글에서 **헥사고날 아키텍처**, Onion, Screaming, DCI, BCE가 세부는 달라도 모두 층으로 관심사를 나눈다고 보고, 이를 동심원 하나로 묶었습니다. 이 구조를 움직이는 규칙이 **의존 규칙**입니다. 소스 코드 의존은 안쪽으로만 향하고, 안쪽 원의 코드는 바깥 원에서 선언한 이름을 쓰면 안 됩니다.",
          "가운데 엔티티는 기업 전체의 업무 규칙, 그다음 유스케이스는 애플리케이션의 업무 규칙입니다. 인터페이스 어댑터는 데이터를 안쪽에 편한 형태와 DB나 웹에 편한 형태 사이에서 바꾸고, SQL은 모두 이 층에 둡니다. 가장 바깥은 웹 프레임워크와 DB 같은 세부입니다.",
          "이 기록의 클린 버전은 여섯 패키지입니다. 같은 권한 상수를 저장소 어댑터에서 바꾸자 gateway와 web 두 패키지만 테스트가 다시 돌았습니다. 가장 바깥 web 패키지를 바꾸면 web 하나만 다시 돌았습니다.",
        ],
        note: {
          kind: "limit",
          text: "그런데 유스케이스는 저장소에 쓰고 결과를 화면에 넘겨야 합니다. 호출은 바깥으로 나가는데, 의존은 어떻게 안쪽을 향할 수 있을까요?",
        },
      },
      {
        keyword: "의존성 역전",
        title: "유스케이스가 인터페이스를 선언하고 바깥이 구현하기",
        scene: SCENES.flow,
        body: [
          "Martin은 호출 흐름이 컨트롤러에서 시작해 유스케이스를 지나 프레젠터에서 끝나지만, 소스 의존은 모두 유스케이스를 향한다고 설명합니다. 이 모순은 **의존성 역전** 원칙으로 풉니다. 유스케이스는 안쪽 원에 선언한 출력 포트 인터페이스를 부르고, 바깥 원의 프레젠터가 그 인터페이스를 구현합니다.",
          "이 기록의 usecase 패키지는 TaskGateway, CreateTaskInputPort, CreateTaskOutputPort를 선언하고, gateway와 presenter 패키지가 구현합니다. 한 요청마다 이들을 엮는 곳은 가장 바깥의 web 패키지입니다. Microsoft는 이렇게 Application Core가 인터페이스를 정의하고 Infrastructure가 구현하며, 시작 시점의 조립 지점에서 [의존성 주입](dependency-injection)으로 연결한다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 규칙은 import 한 줄로 깨집니다. 이 기록에서 유스케이스가 gateway 패키지를 직접 import해도 go build는 통과했습니다. 그렇다면 규칙을 사람이 아니라 도구가 지키게 하면 어떨까요?",
        },
      },
      {
        keyword: "depguard",
        title: "의존 규칙을 린터로 막기",
        scene: SCENES.lint,
        body: [
          "golangci-lint의 **depguard**는 파일 glob마다 import를 막을 패키지 목록과 이유를 정합니다. 이 항목의 golangci.yml은 entity가 usecase, adapter, framework와 encoding/json, net/http, database/sql을, usecase가 adapter와 framework를, adapter가 framework를 import하지 못하게 합니다.",
          "golangci-lint 2.15.0은 이 설정을 config verify로 통과시켰고, 원래 트리에서는 0 issues였습니다. 유스케이스가 gateway를 import한 사본과 엔티티에 JSON 인코딩을 넣은 사본은 둘 다 go build를 통과했지만, depguard가 각각 파일 위치와 규칙 이름, 이유를 붙여 잡았습니다.",
          "Cockburn은 새 층에 업무 로직을 넣지 않겠다고 약속해도 위반을 잡을 장치가 없으면 몇 년 뒤 그 층이 업무 로직으로 어질러진다고 적습니다. ardalis의 최소 클린 아키텍처 템플릿은 NsDepCop으로 층 경계를 강제합니다.",
        ],
        note: {
          kind: "limit",
          text: "규칙을 지키면 원을 넘을 때마다 데이터를 옮겨 담는 코드가 생깁니다. 그 비용은 얼마일까요?",
        },
      },
      {
        keyword: "경계를 넘는 데이터",
        title: "경계마다 단순한 구조체로 옮겨 담기",
        scene: SCENES.cost,
        body: [
          "Martin은 **경계를 넘는 데이터**는 단순한 데이터 구조여야 하고, 엔티티나 DB 행을 그대로 넘기면 안 된다고 적습니다. 데이터는 언제나 안쪽 원에 가장 편한 형태로 넘깁니다.",
          "이 기록의 클린 버전에는 요청 모델, 응답 모델, 저장용 행, 화면용 뷰가 따로 있고, toRow, fromRow, toInput, toOutput, toView 다섯 매퍼가 그 사이를 옮겨 담습니다. go/ast로 센 결과, 같은 흐름의 타입 선언은 계층형 2개에서 클린 14개(그중 인터페이스 3개)로, 줄은 98줄에서 228줄로, 파일은 3개에서 6개로 늘었습니다.",
        ],
        note: {
          kind: "cost",
          text: "단순한 CRUD 하나에도 타입과 매퍼가 몇 배로 늘어납니다. 여섯 패키지 모두 엔티티에 의존하고, 이 기록에서 엔티티의 오류 메시지를 바꾸자 4개가 다시 돌았습니다. go test는 테스트 바이너리가 같으면 캐시한 결과를 쓰고, 그 메시지를 쓰지 않는 gateway와 controller는 바이너리가 같았습니다. Martin은 원이 네 개일 필요는 없다고 적고, ardalis는 여러 프로젝트 템플릿을 크고 오래 가는 애플리케이션에, 한 프로젝트 템플릿을 MVP와 작은 애플리케이션에 권합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Layered architecture",
        gloss:
          "Presentation, business logic and data access stacked as layers, each depending on the one below.",
        slug: "layered-architecture",
      },
      {
        term: "Dependency rule",
        gloss: "Source code dependencies may only point from outer circles to inner ones.",
      },
      {
        term: "Hexagonal architecture",
        gloss:
          "The domain sits in the middle and meets the outside only through ports and adapters.",
        slug: "hexagonal-architecture",
      },
      {
        term: "Dependency inversion",
        gloss:
          "The inner code declares an interface and the outer code implements it, so the source dependency opposes the flow of control.",
      },
      {
        term: "depguard",
        gloss: "A golangci-lint linter that sets which packages each file may import.",
      },
      {
        term: "Data crossing boundaries",
        gloss:
          "Values passed between circles: simple structures shaped for the inner circle, not entities or database rows.",
      },
    ],
    chapters: [
      {
        keyword: "Layered architecture",
        title: "Stack web, service and storage from top to bottom",
        scene: SCENES.layered,
        body: [
          "A common **layered architecture** splits UI, business logic and data access into layers. Microsoft notes that compile-time dependencies then run from top to bottom, so the most important logic depends on data access details and often on the existence of a database, and testing business logic often requires a test database.",
          "This entry's recorded run wrote one create-task flow twice as Go packages. The layered version has three packages, web, service and storage; service imports storage, and every layer uses storage's row type. Changing one permission constant in a storage file and running go test ./... again reran the tests of all three packages.",
        ],
        note: {
          kind: "limit",
          text: "The business rules are tied to storage details, so a storage change reruns the rules' tests too. So what if the direction were inverted, so that the details depend on the rules?",
        },
      },
      {
        keyword: "Dependency rule",
        title: "Point source dependencies only inward",
        scene: SCENES.rings,
        body: [
          "In his 2012 post Robert C. Martin observes that **hexagonal architecture**, Onion, Screaming, DCI and BCE vary in their details but all separate concerns by dividing software into layers, and integrates them into one set of concentric circles. The rule that makes it work is the **dependency rule**: source code dependencies can only point inwards, and code in an inner circle must not mention a name declared in an outer circle.",
          "Entities in the centre hold enterprise-wide business rules; use cases around them hold application-specific rules. Interface adapters convert data between the form most convenient for the inner circles and the form most convenient for the database or the web, and all the SQL stays in that layer. The outermost circle holds details such as the web framework and the database.",
          "The clean version in this run has six packages. Changing the same permission constant in the storage adapter reran the tests of only two packages, gateway and web. Changing the outermost web package reran web alone.",
        ],
        note: {
          kind: "limit",
          text: "But the use case has to write to storage and hand its result to the screen. Calls go outward; how can the dependencies still point inward?",
        },
      },
      {
        keyword: "Dependency inversion",
        title: "The use case declares interfaces, the outside implements them",
        scene: SCENES.flow,
        body: [
          "Martin explains that the flow of control begins in the controller, moves through the use case and ends in the presenter, while every source code dependency points toward the use cases. **Dependency inversion** resolves this: the use case calls an output port interface declared in its own circle, and the presenter in the outer circle implements it.",
          "The usecase package in this run declares TaskGateway, CreateTaskInputPort and CreateTaskOutputPort, and the gateway and presenter packages implement them. The outermost web package wires them together for each request. Microsoft describes the same arrangement: the Application Core defines interfaces, Infrastructure implements them, and [dependency injection](dependency-injection) wires them at the app's composition root.",
        ],
        note: {
          kind: "limit",
          text: "One import line breaks the rule. In this run go build still passed when the use case imported the gateway package directly. So what if a tool, not people, kept the rule?",
        },
      },
      {
        keyword: "depguard",
        title: "Block outward imports with a linter",
        scene: SCENES.lint,
        body: [
          "golangci-lint's **depguard** sets, per file glob, a list of packages to deny with a reason for each. This entry's golangci.yml keeps entity from importing usecase, adapter, framework, encoding/json, net/http and database/sql, usecase from importing adapter and framework, and adapter from importing framework.",
          "golangci-lint 2.15.0 accepted the file with config verify and reported 0 issues on the original tree. A copy where the use case imports the gateway and a copy that adds JSON encoding to the entity both passed go build, and depguard caught each with the file position, the rule's name and its reason.",
          "Cockburn notes that a new layer promised to stay free of business logic, with no mechanism to detect a violation, is found cluttered with business logic a few years later. ardalis's minimal clean architecture template enforces its layer boundaries with NsDepCop.",
        ],
        note: {
          kind: "limit",
          text: "Keeping the rule means code that copies data every time it crosses a circle. What does that cost?",
        },
      },
      {
        keyword: "Data crossing boundaries",
        title: "Copy into simple structures at every boundary",
        scene: SCENES.cost,
        body: [
          "Martin writes that **data crossing boundaries** should be simple data structures, and that passing entities or database rows across is cheating. Data always crosses in the form most convenient for the inner circle.",
          "The clean version in this run has a request model, a response model, a storage row and a view, and five mappers, toRow, fromRow, toInput, toOutput and toView, copy between them. Counted with go/ast, the same flow grew from 2 type declarations in the layered version to 14 in the clean one (3 of them interfaces), from 98 lines to 228, and from 3 files to 6.",
        ],
        note: {
          kind: "cost",
          text: "Even a simple CRUD flow multiplies its types and mappers. All six packages depend on the entity, and in this run changing its error message reran four of them. The go test cache reuses a result when the test binary is the same, and the binaries of gateway and controller, which don't use that message, did not change. Martin says there is no rule that there must be four circles, and ardalis recommends the multi-project template for larger, long-lived applications and the single-project one for MVPs and smaller applications.",
        },
      },
    ],
  },
};
