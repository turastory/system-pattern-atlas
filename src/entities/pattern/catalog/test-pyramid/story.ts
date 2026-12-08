import type { SceneId } from "@/entities/pattern/catalog/test-pyramid/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/test-pyramid.tsv
// 기록한 실행: research/verify/test-pyramid/run.py (results.tsv, recordedRuns.ts). lab은 만든 예입니다.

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
        term: "E2E 테스트",
        gloss: "UI나 API 같은 바깥 입구부터 시스템 전체를 거쳐 동작을 확인하는 테스트입니다.",
      },
      {
        term: "아이스크림 콘",
        gloss:
          "E2E 테스트가 많고 통합, 단위 테스트가 적은, 피라미드를 뒤집은 모양의 테스트 구성입니다.",
      },
      {
        term: "단위 테스트",
        gloss: "함수나 클래스 같은 작은 단위를 확인하는, 범위가 가장 좁은 테스트입니다.",
      },
      {
        term: "테스트 피라미드",
        gloss:
          "단위 테스트를 가장 많이 두고 상위로 갈수록 테스트를 적게 두는 자동 테스트 구성입니다.",
      },
      {
        term: "관찰 가능한 동작",
        gloss: "입력에 대해 밖에서 보이는 결과로, 내부 호출 순서 같은 구현 세부와 구분됩니다.",
      },
      {
        term: "배포 파이프라인",
        gloss: "변경을 운영에 내보내기까지 빌드와 테스트를 단계별로 돌리는 자동화된 흐름입니다.",
      },
    ],
    chapters: [
      {
        keyword: "E2E 테스트",
        title: "사용자처럼 HTTP로 모든 규칙 확인하기",
        scene: "cone",
        body: [
          "이 항목의 lab은 설명을 위해 만든 예입니다. Go로 만든 체크아웃 서비스는 장바구니에 쿠폰 할인(상한 5,000원)과 배송비(50,000원부터 무료)를 매기고, 주문을 메모리 저장소에 넣고, HTTP로 요청을 받습니다. 첫 스위트 cone은 거의 모든 규칙을 실제 HTTP 서버에 요청을 보내 확인합니다. Martin Fowler는 자신의 경력 대부분에서 테스트 자동화가 UI로 애플리케이션을 움직이는 테스트를 뜻했다고 씁니다. 이렇게 바깥 입구부터 시스템 전체를 거치는 테스트가 **E2E 테스트**입니다.",
          "한 머신에서 로컬로 기록한 실행에서 cone은 테스트 17개 가운데 E2E가 14개, 서비스 2개, 단위 1개였고, 스위트 한 번 실행은 중앙값 13020µs였습니다. Fowler는 UI를 거치는 E2E 테스트가 깨지기 쉽고, 작성 비용이 크고, 실행이 오래 걸린다고 씁니다. 이 lab의 E2E는 브라우저 없이 같은 프로세스의 HTTP 서버를 부르므로 실제 UI 테스트보다 훨씬 쌉니다.",
        ],
        note: {
          kind: "limit",
          text: "위가 넓고 아래가 좁은 이 스위트는 버그가 났을 때 어디를 가리킬까요?",
        },
      },
      {
        keyword: "아이스크림 콘",
        title: "실패가 원인과 먼 곳에서 나는 구성",
        scene: "coneBugs",
        body: [
          "Fowler는 UI 테스트에 기대는 방식이 곧 문제에 부딪혀 **아이스크림 콘**이 된다고 씁니다. Software Engineering at Google은 E2E 테스트가 많고 통합, 단위 테스트가 적은 이 모양이 느리고 믿기 어렵고 다루기 어렵다고 설명합니다.",
          "lab에 버그 4개를 하나씩 심었습니다. cap은 pricing에서 할인 상한을 빼고, boundary는 무료 배송 기준을 50,000원 초과로 바꾸고, wiring은 httpapi가 쿠폰을 다른 JSON 필드에서 읽게 하고, save는 checkout이 금액을 넣기 전에 주문을 저장하게 합니다. cone은 넷을 모두 잡았습니다. 실패한 테스트는 cap 3개, boundary 2개, wiring 5개, save 1개였고, 버그가 있는 패키지 안에서 실패한 테스트는 wiring의 5개뿐이었습니다. 나머지는 httpapi의 E2E 테스트가 금액이 틀렸다고만 알렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "실패가 원인 위치를 가리키게 하려면 어떻게 해야 할까요? Fowler는 상위 테스트가 드러낸 버그를 고치기 전에 단위 테스트로 재현하라고 합니다.",
        },
      },
      {
        keyword: "단위 테스트",
        title: "규칙마다 함수 단위로 확인하기",
        scene: "unitBugs",
        body: [
          "두 번째 스위트 unit은 pricing의 도우미 함수 subtotal, couponRate, capDiscount, shippingFee와 Price를 하나씩 부르는 **단위 테스트** 12개, 저장소 단위 테스트 2개, HTTP 스모크 테스트 1개로 이루어집니다. 스위트 한 번 실행은 중앙값 960µs였습니다. Ham Vocke는 괜찮은 머신에서 단위 테스트 수천 개를 몇 분 안에 돌릴 수 있다고 쓰고, 단위 테스트가 대개 외부 협력자를 [테스트 대역](test-double)으로 바꾼다고 설명합니다.",
          "cap과 boundary에서는 pricing의 테스트가 2개씩 실패해 원인 위치를 바로 가리켰습니다. wiring과 save에서는 실패한 테스트가 0개였습니다. 부품은 각각 맞게 동작했고 버그는 부품을 잇는 곳에 있었습니다. Google Testing Blog는 단위 테스트가 실패를 격리하지만, 단위가 따로 잘 동작해도 함께 잘 동작하는지는 알 수 없다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "단위 테스트 위에 연결을 확인하는 테스트를 조금만 얹으면 어떨까요? 이것이 **테스트 피라미드**입니다.",
        },
      },
      {
        keyword: "테스트 피라미드",
        title: "아래를 넓게, 위로 갈수록 적게 두기",
        scene: "pyramidBugs",
        body: [
          "Fowler는 **테스트 피라미드**의 핵심이 GUI를 거치는 상위 테스트보다 하위의 단위 테스트를 훨씬 많이 두는 것이라고 쓰고, 그 사이에 서비스 계층을 거치는 테스트 층도 권합니다. Vocke는 원래 피라미드에서 두 가지를 기억하라고 합니다. 세분성이 다른 테스트를 쓰고, 상위로 갈수록 테스트를 적게 둡니다. Google은 대략 단위 80%, 통합 15%, E2E 5%를 목표로 둡니다.",
          "세 번째 스위트 pyramid는 pricing.Price만 부르는 단위 테스트 10개, 저장소 단위 테스트 2개, checkout의 서비스 테스트 2개, E2E 테스트 2개입니다. 버그 넷을 모두 잡았고, 실패한 테스트는 모두 7개로 cone의 11개보다 적었으며, 그중 6개가 버그가 있는 패키지 안에 있었습니다. 스위트 한 번 실행은 중앙값 2280µs였습니다.",
        ],
        note: {
          kind: "cost",
          text: "모양만으로는 충분하지 않습니다. 단위 테스트가 무엇을 부르느냐에 따라 리팩터링 한 번에 많은 테스트가 깨질 수 있습니다. 동작을 바꾸지 않는 리팩터링에서는 어떤 테스트가 깨질까요?",
        },
      },
      {
        keyword: "관찰 가능한 동작",
        title: "구조를 바꿔도 깨지지 않는 테스트 두기",
        scene: "refactor",
        body: [
          "pricing.go의 도우미 네 개를 Price 안으로 합치고 쿠폰 할인율을 표로 옮기는 리팩터링을 했습니다. 14줄이 늘고 42줄이 줄었고 Price의 동작은 같습니다. cone과 pyramid에서는 깨진 테스트가 0개였습니다. unit은 pricing 패키지가 빌드되지 않아 테스트 12개가 돌지 못했고, 그중 10개가 없어진 도우미를 불렀습니다.",
          "Vocke는 내부 코드 구조를 단위 테스트에 반영하지 말고 **관찰 가능한 동작**을 테스트하라고 씁니다. Software Engineering at Google은 인터페이스를 바꾸지 않는 순수한 리팩터링에서 테스트를 고쳐야 한다면 테스트가 알맞은 추상화 수준에서 쓰이지 않은 것이라고 설명합니다. pyramid의 단위 테스트는 호출하는 쪽이 쓰는 Price만 불렀습니다.",
        ],
        note: {
          kind: "limit",
          text: "층마다 속도가 다르다면, 어느 테스트를 언제 돌려야 할까요?",
        },
      },
      {
        keyword: "배포 파이프라인",
        title: "빠른 테스트를 앞 단계에서 먼저 돌리기",
        scene: "pipeline",
        body: [
          "Vocke는 빠른 테스트를 **배포 파이프라인**의 앞 단계에, 범위가 넓어 오래 걸리는 테스트를 뒤 단계에 두면 피드백을 몇 초나 몇 분 안에 받는다고 씁니다. 단계를 나누는 기준은 테스트 종류가 아니라 속도와 범위입니다. 그는 이 배치를 [지속적 전달](continuous-delivery)의 기본 가치인 빠른 피드백에서 끌어냅니다.",
          "이 항목의 설정 예시는 GitHub Actions 작업 둘입니다. unit 작업의 go test -short는 Go 예제에서 단위 테스트 10개(최상위 2개, 하위 테스트 8개)를 통과시키고 E2E 테스트를 건너뛰었습니다. unit이 통과해야 시작하는 e2e 작업의 go test -run E2E는 E2E 테스트 1개를 돌렸습니다. actionlint 1.7.7은 이 워크플로에서 지적이 없었습니다. Fowler는 상위 테스트를 두 번째 방어선이라고 부릅니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "End-to-end test",
        gloss:
          "A test that checks behaviour through the whole system from an outer entry point such as the UI or an API.",
      },
      {
        term: "Ice-cream cone",
        gloss:
          "A test portfolio shaped like an inverted pyramid: many end-to-end tests and few integration or unit tests.",
      },
      {
        term: "Unit test",
        gloss: "The narrowest-scoped test, checking a small unit such as a function or a class.",
      },
      {
        term: "Test pyramid",
        gloss:
          "A portfolio of automated tests with the most unit tests and fewer tests the higher the level.",
      },
      {
        term: "Observable behaviour",
        gloss:
          "The result visible from outside for a given input, as opposed to implementation details such as the order of internal calls.",
      },
      {
        term: "Deployment pipeline",
        gloss:
          "The automated flow that builds and tests a change in stages on its way to production.",
      },
    ],
    chapters: [
      {
        keyword: "End-to-end test",
        title: "Check every rule over HTTP, like a user",
        scene: "cone",
        body: [
          "This entry's lab is a constructed example. A checkout service written in Go prices a cart with a coupon discount (capped at 5,000 won) and shipping (free from 50,000 won), puts the order in an in-memory store, and takes requests over HTTP. The first suite, cone, checks almost every rule by sending requests to a real HTTP server. Martin Fowler writes that for much of his career test automation meant tests that drove an application through its user interface. A test that goes through the whole system from an outer entry point like this is an **end-to-end test**.",
          "In the run recorded locally on one machine, 14 of the cone suite's 17 tests were end-to-end, 2 were service tests and 1 was a unit test, and one run of the suite took a median 13020 µs. Fowler writes that tests running end-to-end through the UI are brittle, expensive to write, and time consuming to run. The lab's end-to-end tests call an in-process HTTP server with no browser, so they are far cheaper than real UI tests.",
        ],
        note: {
          kind: "limit",
          text: "Where does a suite that is wide at the top and narrow at the bottom point when a bug lands?",
        },
      },
      {
        keyword: "Ice-cream cone",
        title: "Failures that land far from the cause",
        scene: "coneBugs",
        body: [
          "Fowler writes that relying on UI tests quickly runs into trouble, becoming an **ice-cream cone**. Software Engineering at Google explains that this shape, with many end-to-end tests and few integration or unit tests, tends to be slow, unreliable, and difficult to work with.",
          "Four bugs were injected into the lab, one at a time. cap removes the discount cap in pricing; boundary makes free shipping start above 50,000 won; wiring makes httpapi read the coupon from another JSON field; save makes checkout store the order before its amounts are set. The cone suite caught all four. The failing tests were 3 for cap, 2 for boundary, 5 for wiring and 1 for save, and the only failures inside the package holding the bug were the 5 for wiring. For the rest, end-to-end tests in httpapi only reported a wrong amount.",
        ],
        note: {
          kind: "limit",
          text: "How do you make a failure point at where the cause is? Fowler advises replicating a bug exposed by a high-level test with a unit test before fixing it.",
        },
      },
      {
        keyword: "Unit test",
        title: "Check each rule one function at a time",
        scene: "unitBugs",
        body: [
          "The second suite, unit, has 12 **unit tests** that each call one of the pricing helpers (subtotal, couponRate, capDiscount, shippingFee) or Price, 2 unit tests of the store, and 1 HTTP smoke test. One run of the suite took a median 960 µs. Ham Vocke writes that on a decent machine you can expect to run thousands of unit tests within a few minutes, and that a unit test typically replaces external collaborators with [test doubles](test-double).",
          "For cap and boundary, 2 tests in pricing failed each time, pointing straight at the cause. For wiring and save, 0 tests failed. Each part worked on its own, and the bugs sat where the parts connect. The Google Testing Blog writes that unit tests isolate failures, but even if the units work well in isolation, you do not know if they work well together.",
        ],
        note: {
          kind: "limit",
          text: "What if a few tests that check the connections sat on top of the unit tests? That is the **test pyramid**.",
        },
      },
      {
        keyword: "Test pyramid",
        title: "Wide at the bottom, fewer the higher you go",
        scene: "pyramidBugs",
        body: [
          "Fowler writes that the essential point of the **test pyramid** is to have many more low-level unit tests than high-level tests running through a GUI, and it also argues for a layer of tests through the service layer in between. Vocke says to remember two things from the original pyramid: write tests with different granularity, and the more high-level you get, the fewer tests you should have. Google aims for roughly 80% unit, 15% integration and 5% end-to-end tests.",
          "The third suite, pyramid, has 10 unit tests that call only pricing.Price, 2 unit tests of the store, 2 service tests in checkout and 2 end-to-end tests. It caught all four bugs with 7 failing tests in total, fewer than the cone's 11, and 6 of them were inside the package holding the bug. One run of the suite took a median 2280 µs.",
        ],
        note: {
          kind: "cost",
          text: "The shape alone is not enough. Depending on what unit tests call, one refactoring can break many of them. Which tests break on a refactoring that keeps behaviour?",
        },
      },
      {
        keyword: "Observable behaviour",
        title: "Tests that survive a change of structure",
        scene: "refactor",
        body: [
          "A refactoring folded the four helpers of pricing.go into Price and moved the coupon rates into a table. It added 14 lines and removed 42, and Price behaves the same. The cone and pyramid suites had 0 broken tests. In the unit suite the pricing package failed to build, so 12 tests could not run, and 10 of them called a removed helper.",
          "Vocke writes: don't reflect your internal code structure within your unit tests; test for **observable behaviour** instead. Software Engineering at Google explains that if tests must change in a pure refactoring that keeps the interface, the tests were not written at an appropriate level of abstraction. The pyramid suite's unit tests called only Price, the function callers use.",
        ],
        note: {
          kind: "limit",
          text: "If the levels run at different speeds, which tests should run when?",
        },
      },
      {
        keyword: "Deployment pipeline",
        title: "Run the fast tests first, in an early stage",
        scene: "pipeline",
        body: [
          "Vocke writes that putting fast tests in the earlier stages of the **deployment pipeline** and longer-running, broader-scoped tests in later stages gets you feedback within seconds or a few minutes. Stages are driven by speed and scope, not by the types of tests. He derives this from fast feedback, a foundational value of [continuous delivery](continuous-delivery).",
          "This entry's config example is two GitHub Actions jobs. In the unit job, go test -short passed 10 unit tests in the Go example (2 top-level, 8 subtests) and skipped the end-to-end test. The e2e job, which starts only after unit passes, ran the one end-to-end test with go test -run E2E. actionlint 1.7.7 found nothing in the workflow. Fowler calls high-level tests a second line of test defense.",
        ],
      },
    ],
  },
};
