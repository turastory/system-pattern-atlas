import type { SceneId } from "@/entities/pattern/catalog/layered-architecture/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/layered-architecture.tsv
// 기록한 실행: research/verify/layered-architecture/run.sh (results.tsv, recordedRuns.ts)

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
        term: "관심사 분리",
        gloss: "코드를 책임과 경계가 분명한 단위로 나누는 원칙입니다.",
      },
      {
        term: "계층형 아키텍처",
        gloss:
          "코드를 표현, 비즈니스, 데이터 접근 같은 층으로 나누고 위 층이 아래 층만 부르게 하는 구조입니다.",
      },
      {
        term: "닫힌 계층",
        gloss: "한 계층이 바로 아래 계층만 부를 수 있는 규칙입니다.",
      },
      {
        term: "열린 계층",
        gloss: "한 계층이 자기 아래의 어느 계층이든 부를 수 있는 규칙입니다.",
      },
      {
        term: "변경 파급",
        gloss: "한 가지 변경이 여러 계층의 파일을 차례로 고치게 만드는 현상입니다.",
      },
      {
        term: "의존 규칙 검사",
        gloss:
          "어느 계층이 어느 계층을 import해도 되는지 린터나 테스트로 확인하는 일입니다. depguard, no-restricted-imports, ArchUnit이 이 일을 합니다.",
      },
    ],
    chapters: [
      {
        keyword: "관심사 분리",
        title: "핸들러 하나에 HTTP, 규칙, SQL을 모두 넣기",
        scene: "mixed",
        body: [
          "가장 단순한 서버는 요청을 받는 핸들러가 입력을 읽고, 회원 등급 같은 규칙을 계산하고, SQL까지 직접 씁니다. Microsoft 가이드는 새 ASP.NET Core 프로젝트가 표현, 비즈니스, 데이터 접근 로직을 모두 담은 프로젝트 하나로 시작한다고 설명합니다. 프로젝트가 커지면 어느 클래스가 어느 클래스에 의존해야 하는지 드러나지 않습니다.",
          "이 장면에는 HTTP 핸들러와 야간 리포트 CLI가 있고, 각자 등급 규칙의 사본을 갖습니다. 기록한 실행에서 gold 기준을 1,000점에서 2,000점으로 올리며 HTTP 쪽만 고치자, 1,500점 회원이 HTTP에서 silver, 리포트에서 gold가 됐습니다. 두 사본을 다 고치려면 파일 2개를 고쳐야 했습니다. Node 24에서 SQLite를 메모리에 두고 한 머신에서 돌린 로컬 실행입니다.",
        ],
        note: {
          kind: "limit",
          text: "규칙이 진입점마다 복사되고, 하나를 빠뜨리면 같은 회원이 두 등급을 받습니다. 그렇다면 책임별로 층을 나누고 규칙을 한 층에만 두면 어떨까요?",
        },
      },
      {
        keyword: "계층형 아키텍처",
        title: "표현, 비즈니스, 데이터 접근으로 나누기",
        scene: "layered",
        body: [
          "**계층형 아키텍처**는 코드를 표현(UI), 비즈니스 로직, 데이터 접근으로 나누고 위 층이 아래 층만 부르게 합니다. Fowler는 이렇게 나누는 주된 이유로 한 번에 생각할 범위를 줄이는 점을 들고, 경계가 구현을 바꿔 끼우고 테스트를 붙이는 자리가 된다고 덧붙입니다. Azure 문서는 위 계층이 아래 계층을 쓸 수 있지만 아래 계층은 위 계층을 쓰지 않는다고 정리합니다.",
          "이제 등급 규칙은 비즈니스 계층의 __MemberService__에만 있고, HTTP 핸들러와 리포트 CLI가 같은 메서드를 부릅니다. 기록한 실행에서 규칙을 바꾸는 데 고친 파일은 business/member.ts 하나였고, HTTP와 리포트 모두 silver를 냈습니다. Android 가이드도 UI 계층과 데이터 계층, 그 사이의 선택적인 도메인 계층으로 같은 방향의 구조를 권합니다.",
        ],
        note: {
          kind: "cost",
          text: "규칙은 한 곳에 모였지만, 모든 요청이 정해진 층을 차례로 지나야 합니다. 그렇다면 비즈니스 계층이 할 일이 없는 요청은 어떻게 될까요?",
        },
      },
      {
        keyword: "닫힌 계층",
        title: "요청이 모든 계층을 차례로 지나기",
        scene: "closed",
        body: [
          "**닫힌 계층**에서는 한 계층이 바로 아래 계층만 부릅니다. Microsoft 가이드의 N-Layer도 UI가 DAL을 직접 부르지 않고 BLL만 DAL을 거치게 합니다. 이 규칙은 의존을 줄이지만, 조회나 삭제처럼 규칙이 없는 요청도 비즈니스 계층을 지나야 합니다.",
          "기록한 실행의 TypeScript 버전에서 비즈니스 메서드 6개 중 listMembers, renameMember, deleteMember 3개는 [저장소](repository) 호출을 같은 인자로 그대로 넘기기만 했습니다. Go 버전도 6개 중 Find, Rename, Delete 3개가 그랬습니다. Azure는 중간 계층이 기본 CRUD만 하면 의미 있는 가치 없이 지연과 복잡도를 더한다고 설명합니다. 같은 프로세스 안에서는 호출 비용이 문제가 아니었습니다. 한 머신에서 Go 벤치마크를 5번 돌린 중앙값은 세 계층을 지난 이름 변경이 19.67ns, 저장소를 바로 부른 경우가 19.82ns였습니다.",
        ],
        note: {
          kind: "cost",
          text: "넘기기만 하는 메서드는 읽고 고칠 코드만 늘립니다. 그렇다면 단순한 요청은 비즈니스 계층을 건너뛰게 하면 어떨까요?",
        },
      },
      {
        keyword: "열린 계층",
        title: "단순한 요청은 계층을 건너뛰기",
        scene: "open",
        body: [
          "**열린 계층**에서는 한 계층이 자기 아래의 어느 계층이든 부를 수 있습니다. Azure 문서는 닫힌 계층이 계층 사이의 의존을 줄인다고 설명합니다. 물리적인 tier에 대해서는 건너뛰기를 허용하는 방식이 결합을 늘려 변경을 어렵게 하고, 두 방식을 한 시스템에서 섞어 쓸 수도 있다고 덧붙입니다.",
          "기록한 실행에서 목록, 이름 변경, 삭제를 컨트롤러가 저장소에 직접 맡기자 비즈니스 메서드는 3개로 줄고 넘기기만 하는 메서드는 없어졌습니다. 대신 표현 계층의 파일 2개가 데이터 접근 계층을 import하게 됐고, 닫힌 계층 규칙을 둔 ESLint는 그 두 import를 오류로 보고했습니다.",
        ],
        note: {
          kind: "cost",
          text: "표현 계층이 저장소의 모양을 알게 되어, 저장소를 바꾸면 표현 계층도 고쳐야 합니다. 그렇다면 계층이 모두 관여하는 변경은 얼마나 퍼질까요?",
        },
      },
      {
        keyword: "변경 파급",
        title: "필드 하나가 모든 계층을 지나기",
        scene: "ripple",
        body: [
          "계층은 책임을 나누지만, 화면에 보일 새 데이터는 저장, 규칙, 응답을 모두 거칩니다. 이렇게 한 변경이 계층마다 파일을 고치게 하는 것이 **변경 파급**입니다.",
          "기록한 실행에서 회원에 nickname 필드를 더하자 계층 버전은 data/memberRepository.ts, business/memberService.ts, presentation/dto.ts, presentation/memberController.ts의 파일 4개를 22줄 고쳤습니다. 핸들러 하나에 모두 넣은 버전은 파일 1개를 7줄 고쳤습니다. 두 버전 모두 응답에 nickname이 나왔고 tsc 오류는 없었습니다.",
        ],
        note: {
          kind: "limit",
          text: "계층의 경계는 약속일 뿐이라, 급할 때 아래 계층이 위 계층의 타입을 import해도 컴파일러는 막지 않습니다. 그렇다면 이 약속을 도구로 검사하면 어떨까요?",
        },
      },
      {
        keyword: "의존 규칙 검사",
        title: "린터로 위쪽 import 막기",
        scene: "guard",
        body: [
          "**의존 규칙 검사**는 어느 계층이 어느 계층을 import해도 되는지 도구로 확인합니다. ESLint의 no-restricted-imports는 import할 수 없는 모듈을 패턴으로 지정하고, golangci-lint의 depguard는 파일 범위별로 금지할 패키지를 정합니다. Java에서는 ArchUnit의 layeredArchitecture()가 같은 규칙을 테스트로 검사합니다.",
          "기록한 실행에서 데이터 접근 계층의 memberRepository.ts가 표현 계층의 응답 타입을 import하게 고쳤습니다. tsc는 오류 0개로 통과했고, 이 페이지의 ESLint 설정은 그 import를 no-restricted-imports 오류 1건으로 잡았습니다. Go에서도 go build는 통과했고 depguard가 1건을 보고했습니다. 위쪽 import가 순환을 만들 때만 Go 컴파일러가 import cycle not allowed로 빌드를 멈췄습니다.",
        ],
        note: {
          kind: "limit",
          text: "규칙을 지켜도 비즈니스 계층은 여전히 데이터 접근 계층에 의존하고, 규칙 테스트에 DB가 따라옵니다. 의존 방향을 뒤집는 방법은 [헥사고날 아키텍처](hexagonal-architecture)와 [클린 아키텍처](clean-architecture)에서 다룹니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Separation of concerns",
        gloss: "Splitting code into units with clearly defined responsibilities and boundaries.",
      },
      {
        term: "Layered architecture",
        gloss:
          "Splitting code into layers such as presentation, business and data access, where an upper layer calls only the layers under it.",
      },
      {
        term: "Closed layers",
        gloss: "A rule that a layer can call only the next layer down.",
      },
      {
        term: "Open layers",
        gloss: "A rule that a layer can call any layer under it.",
      },
      {
        term: "Change ripple",
        gloss: "One change that makes you edit a file in each layer in turn.",
      },
      {
        term: "Dependency rule check",
        gloss:
          "Checking with a linter or a test which layer may import which. depguard, no-restricted-imports and ArchUnit do this.",
      },
    ],
    chapters: [
      {
        keyword: "Separation of concerns",
        title: "Put HTTP, rules and SQL in one handler",
        scene: "mixed",
        body: [
          "The simplest server has the handler read the request, work out rules such as a member's grade, and write the SQL itself. Microsoft's guide says a new ASP.NET Core project starts out as one project that contains presentation, business and data access logic. As the project grows, there is no clear indication of which classes should depend on which others.",
          "This scene has an HTTP handler and a nightly report CLI, each with its own copy of the grading rule. In the recorded run, moving gold from 1,000 to 2,000 points in the HTTP copy only left a 1,500-point member silver over HTTP and gold in the report. Changing both copies meant editing 2 files. These are local runs on one machine, Node 24 with SQLite in memory.",
        ],
        note: {
          kind: "limit",
          text: "The rule is copied into each entry point, and missing one gives the same member two grades. So what if code were split into layers by responsibility, with the rule in one layer only?",
        },
      },
      {
        keyword: "Layered architecture",
        title: "Split presentation, business and data access",
        scene: "layered",
        body: [
          "A **layered architecture** splits code into presentation (UI), business logic and data access, and lets an upper layer call only the layers under it. Fowler gives reducing the scope of attention as the main reason for the split, and adds that the boundaries are seams to substitute implementations and to test. Azure's guide puts it as: a higher layer can use services in a lower layer, but a lower layer can't use services in a higher layer.",
          "Now the grading rule lives only in __MemberService__ in the business layer, and the HTTP handler and the report CLI call the same method. In the recorded run the rule change touched one file, business/member.ts, and both HTTP and the report said silver. Android's guide recommends a structure in the same direction: a UI layer, a data layer and an optional domain layer between them.",
        ],
        note: {
          kind: "cost",
          text: "The rule sits in one place, but every request now has to pass the layers in order. So what happens to requests the business layer has nothing to do for?",
        },
      },
      {
        keyword: "Closed layers",
        title: "Every request passes every layer",
        scene: "closed",
        body: [
          "With **closed layers** a layer can only call the next layer immediately down. Microsoft's N-Layer has the UI never call the DAL directly; only the BLL goes through the DAL. The rule limits dependencies, but requests with no rules, such as a list or a delete, still pass the business layer.",
          "In the recorded TypeScript version, 3 of the 6 business methods, listMembers, renameMember and deleteMember, only forwarded the call to the [repository](repository) with the same arguments. In the Go version 3 of 6, Find, Rename and Delete, did the same. Azure says a middle tier that only performs basic CRUD operations adds latency and complexity without delivering meaningful value. Inside one process the call cost was not the issue: the median of five Go benchmark runs on one machine was 19.67 ns for a rename through three layers and 19.82 ns for the same call on the repository.",
        ],
        note: {
          kind: "cost",
          text: "Methods that only forward add code to read and change. So what if simple requests skipped the business layer?",
        },
      },
      {
        keyword: "Open layers",
        title: "Let simple requests skip a layer",
        scene: "open",
        body: [
          "With **open layers** a layer can call any layer under it. Azure's guide says a closed layer architecture limits the dependencies between layers. For tiers, it adds that the relaxed approach, which lets requests skip tiers, has more couplings, which makes changes more difficult, and that both approaches can be combined in one system.",
          "In the recorded run, handing list, rename and delete from the controller straight to the repository cut the business methods to 3 and left no pass-through methods. In exchange, 2 files in the presentation layer now import data access, and ESLint with the closed-layer rules reported both imports as errors.",
        ],
        note: {
          kind: "cost",
          text: "Presentation now knows the repository's shape, so changing the repository means changing presentation too. So how far does a change that involves every layer spread?",
        },
      },
      {
        keyword: "Change ripple",
        title: "One field passes through every layer",
        scene: "ripple",
        body: [
          "Layers split responsibilities, but new data on the screen passes storage, rules and the response. One change that edits a file in every layer is a **change ripple**.",
          "In the recorded run, adding a nickname field to members edited 4 files in the layered version, data/memberRepository.ts, business/memberService.ts, presentation/dto.ts and presentation/memberController.ts, 22 lines in all. The single-handler version edited 1 file, 7 lines. Both versions returned the nickname and had no tsc errors.",
        ],
        note: {
          kind: "limit",
          text: "Layer boundaries are only a convention, and when a lower layer imports an upper layer's type in a hurry, the compiler does not stop it. So what if a tool checked the convention?",
        },
      },
      {
        keyword: "Dependency rule check",
        title: "Stop upward imports with a linter",
        scene: "guard",
        body: [
          "A **dependency rule check** uses a tool to confirm which layer may import which. ESLint's no-restricted-imports names modules that cannot be imported by pattern, and golangci-lint's depguard lists packages denied per file glob. In Java, ArchUnit's layeredArchitecture() checks the same rules in a test.",
          "In the recorded run, memberRepository.ts in data access was changed to import the presentation layer's response type. tsc passed with 0 errors, and this page's ESLint config caught the import as 1 no-restricted-imports error. In Go, go build passed and depguard reported 1 issue. Only when the upward import closed a cycle did the Go compiler stop the build with import cycle not allowed.",
        ],
        note: {
          kind: "limit",
          text: "Even with the rules kept, the business layer still depends on data access, and tests of its rules bring a database along. Turning that dependency around is covered in [hexagonal architecture](hexagonal-architecture) and [clean architecture](clean-architecture).",
        },
      },
    ],
  },
};
