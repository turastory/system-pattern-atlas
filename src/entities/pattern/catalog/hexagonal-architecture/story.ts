import type { SuiteName } from "@/entities/pattern/catalog/hexagonal-architecture/recordedRuns";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/hexagonal-architecture.tsv
// 기록한 실행: research/verify/hexagonal-architecture/ (site/evidence/verify/hexagonal-architecture/)
// 시간은 한 머신에서 6개 테스트 스위트를 30번 돌린 중앙값이고, 다른 환경의 값이 아닙니다.

export type HexSceneSpec =
  /** Six test cases per suite, filled in row by row. */
  | { readonly kind: "tests"; readonly suites: readonly SuiteName[]; readonly runMs: number }
  /** One call through the hexagon: a test on memory adapters, or HTTP and CLI on real ones. */
  | { readonly kind: "hexagon"; readonly mode: "test" | "drivers"; readonly runMs: number }
  /** Bars that grow to recorded counts. */
  | { readonly kind: "bars"; readonly set: "swap" | "size"; readonly runMs: number };

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: HexSceneSpec;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** How long a scene plays before its last frame holds. */
export const sceneRunMs = (scene: HexSceneSpec) => scene.runMs;
export const HOLD_MS = 2_000;

export const SCENES = {
  direct: { kind: "tests", suites: ["directNoInfra", "directDbOnly", "direct"], runMs: 5_000 },
  ports: { kind: "hexagon", mode: "test", runMs: 4_500 },
  swap: { kind: "bars", set: "swap", runMs: 3_500 },
  drivers: { kind: "hexagon", mode: "drivers", runMs: 6_000 },
  size: { kind: "bars", set: "size", runMs: 3_500 },
} as const satisfies Record<string, HexSceneSpec>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "포트",
        gloss: "애플리케이션이 바깥과 나누는 목적 있는 대화를 정한 인터페이스입니다.",
      },
      {
        term: "어댑터",
        gloss: "포트의 API를 특정 기술(DB, HTTP, 파일)의 신호로 바꾸는 바깥쪽 코드입니다.",
        slug: "adapter",
      },
      {
        term: "주도하는 어댑터",
        gloss: "사용자, 테스트, HTTP 요청처럼 애플리케이션을 부르는 쪽의 어댑터입니다.",
      },
      {
        term: "주도되는 어댑터",
        gloss: "DB나 결제 서비스처럼 애플리케이션이 부르는 쪽의 어댑터입니다.",
      },
      {
        term: "조립 지점",
        gloss: "각 포트에 어떤 어댑터를 꽂을지 정하는 한 곳입니다.",
      },
    ],
    chapters: [
      {
        keyword: "직접 의존",
        title: "주문 규칙에서 DB와 결제 API 바로 부르기",
        scene: SCENES.direct,
        body: [
          "가장 단순한 주문 코드는 규칙 안에서 SQLite 드라이버로 상품을 읽고, fetch로 결제 API를 부르고, 주문을 씁니다. 이 항목의 기록은 이 __직접 호출__ 버전과 포트 버전에 같은 테스트 6개를 돌렸습니다. 모두 Node 24의 node:sqlite와 node:http로 한 머신에서 돌린 결과입니다.",
          "DB 파일에 테이블이 없고 결제 서버가 없으면 6개 중 수량 검사 1개만 통과했고 5개는 SQLite 오류로 실패했습니다. DB만 준비하면 3개가 통과하고, 결제를 부르는 3개는 ECONNREFUSED로 실패했습니다. 테스트마다 새 SQLite 파일과 결제 스텁을 띄우면 6개 모두 통과했고, 스위트 하나의 중앙값은 14.6 ms였습니다.",
          "Cockburn은 이 얽힘을 문제로 꼽습니다. 로직이 외부 DB에 묶이면 DB가 멈추거나 바뀌는 동안 개발자가 일을 못 한다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "규칙 하나를 확인하려 해도 DB 파일과 결제 서버가 있어야 합니다. 그렇다면 규칙이 바깥에 바라는 대화만 인터페이스로 적어 두고, 실제 기술은 그 뒤에 두면 어떨까요?",
        },
      },
      {
        keyword: "포트",
        title: "바깥과 나눌 대화를 인터페이스로 선언하기",
        scene: SCENES.ports,
        body: [
          "Alistair Cockburn은 2005년 글에서 애플리케이션을 사용자, 프로그램, 자동 테스트, 배치 스크립트가 똑같이 구동하고, 실제 장치와 DB 없이 개발하고 테스트할 수 있게 하라고 적습니다. 지킬 규칙은 왼쪽과 오른쪽이 아니라 안쪽과 바깥쪽의 구분이고, 안쪽 코드가 바깥으로 새면 안 됩니다.",
          "**포트**는 목적 있는 대화 하나를 정하고, 그 프로토콜은 API 모양입니다. 이 기록의 코어는 OrderStore와 Payments 두 포트를 선언하고, placeOrder는 그 인터페이스만 부릅니다. Cockburn은 같은 포트에 꽂는 것 중 가장 중요한 것으로 실제 DB 없이 메모리에서 도는 가짜 DB를 꼽습니다.",
          "이 기록에서 코어에 메모리 저장소와 가짜 결제를 꽂자 인프라 없이 6개가 모두 통과했고, 스위트 중앙값은 0.01 ms 미만이었습니다. 같은 테스트를 직접 호출 버전에 돌릴 때는 14.6 ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "메모리 저장소는 테스트용입니다. 실제로 돌리려면 같은 포트에 SQLite나 파일을 꽂아야 합니다. 그때 코어는 얼마나 바뀔까요?",
        },
      },
      {
        keyword: "어댑터",
        title: "같은 포트에 다른 저장소 꽂기",
        scene: SCENES.swap,
        body: [
          "**어댑터**는 포트의 API를 특정 기술의 신호로 바꿉니다. Cockburn은 DB 쪽 포트에 SQL 어댑터, 평면 파일 어댑터, 메모리 가짜 DB를 같이 예로 듭니다. DB를 SQL에서 파일로 옮겨도 API 너머의 대화는 바뀌지 않아야 한다고 적습니다.",
          "이 기록에서 저장소를 SQLite에서 JSON 파일로 바꿨습니다. 직접 호출 버전은 주문 규칙이 든 38줄 파일에서 23줄을 더하고 26줄을 지웠습니다. 포트 버전은 core/order.ts를 한 줄도 바꾸지 않았고, 23줄짜리 fileStore.ts를 더하고 main.ts의 2줄을 바꿨습니다. 바꾼 뒤 세 스위트 모두 6개를 통과했습니다.",
          "Netflix Studio Workflows 팀은 한 엔티티의 읽기를 JSON API에서 GraphQL 데이터 출처로 2시간 안에 옮겼습니다. [저장소 인터페이스](repository)를 구현한 GraphQL 데이터 출처를 만들고, 한 줄을 바꿔 읽기 출처를 바꿨다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "지금까지 바꾼 것은 애플리케이션이 부르는 쪽입니다. 애플리케이션을 부르는 쪽, HTTP와 CLI도 같은 코어에 붙일 수 있을까요?",
        },
      },
      {
        keyword: "주도하는 어댑터",
        title: "HTTP와 CLI가 같은 유스케이스 부르기",
        scene: SCENES.drivers,
        body: [
          "Cockburn은 어댑터를 두 갈래로 나눕니다. 애플리케이션을 구동하는 쪽은 **주도하는 어댑터**이고, 애플리케이션이 답을 얻거나 알리려고 부르는 쪽은 **주도되는 어댑터**입니다. 대화를 누가 시작하느냐로 나눕니다.",
          "이 기록에서 14줄짜리 HTTP 핸들러와 6줄짜리 CLI가 같은 placeOrder를 같은 SQLite 파일에 대고 불렀습니다. HTTP는 201과 주문 1번을, CLI는 주문 2번을 돌려줬고, 결제 한도를 넘는 CLI 주문은 payment_declined로 거절됐습니다. 코어 파일은 바꾸지 않았습니다.",
          "Netflix는 인터랙터를 컨트롤러뿐 아니라 이벤트, cron 작업, 명령줄에서도 부를 수 있다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "어댑터가 늘면 어느 포트에 어느 어댑터를 꽂을지 정하는 곳이 필요합니다. 그 결정은 어디에 두어야 할까요?",
        },
      },
      {
        keyword: "조립 지점",
        title: "조립 지점에서 어댑터 고르기",
        scene: SCENES.size,
        body: [
          "이 기록의 main.ts가 **조립 지점**입니다. 포트마다 어댑터를 고르는 코드는 여기에만 있어서 저장소를 바꿀 때 이 파일의 2줄만 바뀌었습니다. Cockburn은 이 연결을 코드로 직접 쓰거나 Spring 설정 파일로 만들 수 있다고 적고, 의존성 역전 원칙과 Fowler의 [의존성 주입](dependency-injection)을 바꿔 끼울 수 있는 어댑터를 만드는 방법으로 듭니다.",
          "Netflix는 어느 데이터 출처를 쓸지 설정으로 정해 배포와 활성화를 나눈다고 적습니다.",
        ],
        note: {
          kind: "cost",
          text: "같은 주문 흐름이 파일 1개 38줄에서 파일 8개 126줄이 됐고, 그중 코어는 36줄입니다. AWS는 입력과 출력이 여럿이거나 저장소가 바뀔 때가 아니면 어댑터가 유지할 계층 하나를 더할 뿐이고, 계층이 늘어 지연이 생길 수 있다고 적습니다. 실제 SQLite와 HTTP 어댑터를 붙인 통합 스위트는 여전히 필요하고, 이 기록에서 중앙값 16.0 ms로 직접 호출 버전의 14.6 ms와 비슷했습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Port",
        gloss:
          "An interface that fixes one purposeful conversation between the application and the outside.",
      },
      {
        term: "Adapter",
        gloss:
          "Outside code that converts a port's API to the signals of one technology (a database, HTTP, a file).",
        slug: "adapter",
      },
      {
        term: "Driving adapter",
        gloss:
          "An adapter on the side that drives the application, such as a user, a test or an HTTP request.",
      },
      {
        term: "Driven adapter",
        gloss:
          "An adapter on the side the application drives, such as a database or a payment service.",
      },
      {
        term: "Composition root",
        gloss: "The one place that decides which adapter plugs into each port.",
      },
    ],
    chapters: [
      {
        keyword: "Direct dependency",
        title: "Call the database and payment API from the order rules",
        scene: SCENES.direct,
        body: [
          "The simplest order code reads the product with the SQLite driver, calls the payment API with fetch and writes the order, all inside the rules. This entry's recorded run ran the same six tests on this __direct__ version and on a ports version. Both ran on one machine with Node 24's node:sqlite and node:http.",
          "With no tables in the database file and no payment server, only the quantity check passed; five tests failed with a SQLite error. With the database ready, three passed and the three that charge failed with ECONNREFUSED. With a fresh SQLite file per test and a payment stub, all six passed, and the suite's median was 14.6 ms.",
          "Cockburn names this entanglement as the problem. When the application logic is tied to an external database, he writes, the programmers can't work while that database is down or being reworked.",
        ],
        note: {
          kind: "limit",
          text: "Checking one rule needs a database file and a payment server. So what if the rules only wrote down, as interfaces, the conversations they need, and the real technology sat behind them?",
        },
      },
      {
        keyword: "Port",
        title: "Declare the conversations with the outside as interfaces",
        scene: SCENES.ports,
        body: [
          "In his 2005 article Alistair Cockburn states the intent: let an application be driven equally by users, programs, automated tests or batch scripts, and be developed and tested in isolation from its run-time devices and databases. The asymmetry that matters is inside versus outside, not left versus right, and code pertaining to the inside should not leak into the outside.",
          "A **port** identifies a purposeful conversation, and its protocol takes the form of an API. The core in this run declares two ports, OrderStore and Payments, and placeOrder calls only those interfaces. Among the adapters for the same port, Cockburn calls a mock database that sits in memory, without the real database, the most important.",
          "In this run, with an in-memory store and fake payments plugged in, all six tests passed with no infrastructure, at a suite median under 0.01 ms. The same tests on the direct version took 14.6 ms.",
        ],
        note: {
          kind: "limit",
          text: "The in-memory store is for tests. To run for real, SQLite or a file has to plug into the same port. How much does the core change then?",
        },
      },
      {
        keyword: "Adapter",
        title: "Plug a different store into the same port",
        scene: SCENES.swap,
        body: [
          "An **adapter** converts a port's API to the signals of one technology. For the database-side port Cockburn lists an SQL adapter, a flat file adapter and an in-memory mock database, and says that if the database moves from SQL to a flat file, the conversation across the API should not change.",
          "In this run the store moved from SQLite to a JSON file. The direct version added 23 lines and removed 26 in the 38-line file that holds the order rules. The ports version left core/order.ts untouched, added a 23-line fileStore.ts and changed 2 lines of main.ts. After the swap all three suites passed six of six.",
          "Netflix's Studio Workflows team moved the reads for one entity from a JSON API to a GraphQL data source within 2 hours. They built a GraphQL data source that implemented the [repository interface](repository), and a one-line change switched the reads.",
        ],
        note: {
          kind: "limit",
          text: "So far the change was on the side the application calls. Can the side that calls the application, HTTP and a CLI, attach to the same core too?",
        },
      },
      {
        keyword: "Driving adapter",
        title: "HTTP and a CLI call the same use case",
        scene: SCENES.drivers,
        body: [
          "Cockburn splits adapters in two. A **driving adapter** sits on the side that drives the application; a **driven adapter** sits on the side the application drives, to get answers or to notify. The split is about who starts the conversation.",
          "In this run a 14-line HTTP handler and a 6-line CLI called the same placeOrder on the same SQLite file. HTTP answered 201 with order 1, the CLI returned order 2, and a CLI order over the payment limit was rejected as payment_declined. No core file changed.",
          "Netflix writes that an interactor can be triggered not only by a controller but also by an event, a cron job or the command line.",
        ],
        note: {
          kind: "limit",
          text: "With more adapters, something has to decide which adapter plugs into which port. Where should that decision live?",
        },
      },
      {
        keyword: "Composition root",
        title: "Pick the adapters at the composition root",
        scene: SCENES.size,
        body: [
          "In this run main.ts is the **composition root**. The code that picks an adapter for each port lives only there, so swapping the store changed 2 lines of that file. Cockburn says the wiring can be typed in directly or generated from Spring configuration files, and points to the Dependency Inversion Principle and Fowler's [Dependency Injection](dependency-injection) as the way to make swappable adapters.",
          "Netflix decides through configuration which data source to use, which lets them decouple deployment from activation.",
        ],
        note: {
          kind: "cost",
          text: "The same order flow went from 1 file and 38 lines to 8 files and 126 lines, 36 of them in the core. AWS says the adapter code is justified only when there are several inputs and outputs or the data store will change, and otherwise adds a layer to maintain that may also add latency. An integration suite with the real SQLite and HTTP adapters is still needed; in this run its median was 16.0 ms, close to the direct version's 14.6 ms.",
        },
      },
    ],
  },
};
