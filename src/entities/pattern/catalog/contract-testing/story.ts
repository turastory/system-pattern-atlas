import type { SceneId } from "@/entities/pattern/catalog/contract-testing/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/contract-testing.tsv
// 기록한 실행: research/verify/contract-testing/run.sh (results.tsv, recordedRuns.ts)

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
        term: "테스트 대역",
        gloss: "테스트에서 실제 의존 대신 끼워 넣는 객체로, 스텁은 미리 정한 답을 돌려줍니다.",
        slug: "test-double",
      },
      {
        term: "종단 간 테스트",
        gloss: "관련된 서비스를 모두 띄우고 실제 호출로 전체 흐름을 확인하는 테스트입니다.",
      },
      {
        term: "계약 테스트",
        gloss:
          "테스트 대역이 실제 서비스와 같은 답을 주는지 실제 서비스를 불러 확인하는 테스트입니다.",
      },
      {
        term: "소비자 주도 계약",
        gloss:
          "소비자가 실제로 쓰는 요청과 응답을 테스트로 적고, 제공자가 그 테스트를 자기 빌드에서 돌리는 방식입니다.",
      },
      {
        term: "제공자 검증",
        gloss: "pact 파일의 요청을 제공자에 보내고 실제 응답을 기대 응답과 비교하는 단계입니다.",
      },
      {
        term: "can-i-deploy",
        gloss:
          "배포하려는 버전이 그 환경의 다른 버전과 검증된 적이 있는지 Pact Broker에 묻는 명령입니다.",
      },
    ],
    chapters: [
      {
        keyword: "테스트 대역",
        title: "각자 스텁으로 테스트하기",
        scene: "stub",
        body: [
          "두 서비스가 HTTP로 이어져 있으면 각 팀은 자기 쪽만 테스트하기 쉽습니다. 제공자는 자기 핸들러를 테스트하고, 소비자는 제공자 대신 **테스트 대역**을 둡니다. Fowler는 스텁을 테스트 중 호출에 미리 정한 답을 돌려주는 대역이라고 설명합니다.",
          "이 항목의 기록은 소비자 order-web과 제공자 order-api를 TypeScript로 만들었습니다. order-web은 GET /orders/42의 totalCents를 읽어 금액을 보여 줍니다. order-api의 v2 릴리스는 totalCents를 amountCents로 바꿨고, 테스트도 함께 고쳤습니다. v2에서 order-api 단위 테스트 5개와 스텁을 쓴 order-web 테스트 2개가 모두 통과했습니다. 실제로 불렀을 때 화면 값은 129.00 KRW가 아니라 NaN KRW였습니다.",
        ],
        note: {
          kind: "limit",
          text: "스텁은 쓴 시점의 답을 그대로 들고 있고, 제공자의 다음 릴리스와 이어진 것이 없습니다. 그렇다면 두 서비스를 함께 띄워 실제로 불러 보면 어떨까요? 이것이 **종단 간 테스트**입니다.",
        },
      },
      {
        keyword: "종단 간 테스트",
        title: "두 서비스를 함께 띄워 실제로 호출하기",
        scene: "real",
        body: [
          "**종단 간 테스트**는 관련된 서비스를 모두 띄우고 실제 호출로 확인합니다. 기록에서 order-web을 v2에 대고 부른 테스트는 2개 중 1개가 실패해 이름 변경을 잡았습니다.",
          "이 방식은 두 서비스가 같은 시점에 함께 떠 있어야 돕니다. Practical Test Pyramid는 E2E 테스트가 불안정하기로 악명 높고, 유지보수가 많고 느리며, 로컬에서 돌리려면 모든 마이크로서비스를 띄워야 한다고 씁니다. GOV.UK Pay 팀은 Docker Compose로 모든 서비스를 띄운 E2E 테스트가 시간과 자원을 많이 쓴다고 보고했습니다.",
        ],
        note: {
          kind: "cost",
          text: "확인은 정확하지만 환경 전체가 필요합니다. 그렇다면 스텁을 그대로 두고, 스텁이 실제 서비스와 같은 답을 주는지만 따로 확인하면 어떨까요? Fowler는 이것을 **계약 테스트**라고 부릅니다.",
        },
      },
      {
        keyword: "계약 테스트",
        title: "스텁이 실제와 같은 답을 주는지 확인하기",
        scene: "stubcheck",
        body: [
          "Fowler의 **계약 테스트**는 테스트 대역에 대한 호출이 실제 외부 서비스 호출과 같은 결과를 돌려주는지 확인합니다. 실패하면 대역을 고치고, 아마 서비스 계약 변경에 맞춰 코드도 고쳐야 합니다. Fowler는 이 테스트가 정규 배포 파이프라인에서 돌 필요가 없고 하루 한 번이면 충분한 경우가 많다고 씁니다. 실패가 빌드를 깨기보다 다시 맞추는 작업을 만들어야 한다고 봅니다.",
          "기록에서 스텁의 답을 실행 중인 order-api와 비교한 검사는 v2와 v4에서 각각 2개 중 1개가 실패했습니다. createdAt만 뺀 v3에서는 통과했습니다. 스텁에 없는 필드는 확인하지 않기 때문입니다.",
        ],
        note: {
          kind: "limit",
          text: "이 검사는 이미 떠 있는 제공자를 상대로 돌고, 제공자는 누가 어떤 필드를 쓰는지 모릅니다. 그렇다면 소비자의 기대를 파일로 넘겨 제공자가 배포 전에 확인하면 어떨까요? 이것이 **소비자 주도 계약**입니다.",
        },
      },
      {
        keyword: "소비자 주도 계약",
        title: "소비자의 기대를 제공자 빌드에서 검증하기",
        scene: "pact",
        body: [
          "Ian Robinson은 **소비자 주도 계약**에서 제공자 계약이 소비자의 기대를 맞추며 생겨난다고 설명합니다. 각 기대를 확인하는 단위 테스트를 두면 계약이 빌드마다 자동으로 강제되고, 깨는 변경이면 제공자가 즉시 알 수 있습니다. 그는 [견고성 원칙](postels-law)을 들어 수신자는 필요한 만큼만 검증하라고 씁니다.",
          "Pact는 이 방식을 코드로 하는 도구입니다. 소비자 테스트가 Pact의 모의 제공자에 실제 요청을 보내고, 테스트가 끝나면 각 상호작용을 적은 pact 파일을 만듭니다. 기록에서 이 파일은 Pact 명세 4.0, 1,619바이트였고, 상호작용 1개에 order-web이 읽는 필드 currency, id, totalCents만 담았습니다.",
          "제공자는 자기 빌드에서 **제공자 검증**을 돌립니다. 파일의 요청을 제공자에 보내고 실제 응답을 최소 기대 응답과 비교하는 단계입니다. 기록에서 검증은 v2에서만 Actual map is missing the following keys: totalCents로 실패했습니다. createdAt을 뺀 v3는 통과했습니다. Pact 문서가 장점으로 드는 대로, 소비자가 실제로 쓰는 부분만 테스트됩니다.",
        ],
        note: {
          kind: "limit",
          text: "계약은 소비자가 테스트로 적은 상호작용만 지킵니다. 소비자가 부르지만 계약에 적지 않은 호출은 어떻게 될까요?",
        },
      },
      {
        keyword: "can-i-deploy",
        title: "계약이 덮지 않는 호출과 계약을 나누는 비용",
        scene: "gap",
        body: [
          "order-web은 주문 조회와 주문 취소 두 호출을 하고, pact 파일은 조회 하나만 덮습니다. v4는 취소 응답의 status를 state로 바꿨습니다. 기록에서 v4는 Pact 검증을 통과했고, 실제 취소 호출의 화면 값은 order 42: undefined였습니다. 앞 장의 스텁 검사는 취소도 스텁에 있었으므로 v4를 잡았습니다.",
          "계약에는 비용이 있습니다. 기록에서 node_modules의 @pact-foundation 패키지(네이티브 라이브러리 포함)는 14,524KB였고, v2에 대한 vitest 실행 시간 중앙값은 Pact 검증 226ms, order-api 단위 테스트 23ms였습니다. 이 수치는 기기 한 대의 로컬 실행입니다. 팀 사이에서는 파일을 나눠야 하고, Pact Broker의 **can-i-deploy**는 배포하려는 버전과 그 환경의 버전 사이에 성공한 검증이 있는지 보고 0 또는 1로 끝납니다.",
          "GOV.UK Pay 팀은 소비자와 제공자 빌드 사이의 순환 의존을 가장 복잡한 문제로 꼽았고, 기능을 파이프라인에 조금씩 넣으라고 권합니다. Robinson도 이 패턴이 복잡성과 프로토콜 의존을 더하고, 깨는 변경의 만병통치약이 아니라고 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Test double",
        gloss:
          "An object put in place of a real dependency for a test; a stub gives canned answers.",
        slug: "test-double",
      },
      {
        term: "End-to-end test",
        gloss:
          "A test that starts every service involved and checks the whole flow with real calls.",
      },
      {
        term: "Contract test",
        gloss:
          "A test that calls the real service to check that a test double still gives the same answers.",
      },
      {
        term: "Consumer-driven contract",
        gloss:
          "The consumer writes the requests and responses it uses as tests, and the provider runs them in its own build.",
      },
      {
        term: "Provider verification",
        gloss:
          "The step that sends the pact file's requests to the provider and compares the actual responses with the expected ones.",
      },
      {
        term: "can-i-deploy",
        gloss:
          "A command that asks the Pact Broker whether the version about to be deployed was verified against the versions in that environment.",
      },
    ],
    chapters: [
      {
        keyword: "Test double",
        title: "Each team tests against a stub",
        scene: "stub",
        body: [
          "When two services talk over HTTP, each team finds it easy to test only its own side. The provider tests its handlers, and the consumer puts a **test double** in place of the provider. Fowler describes stubs as doubles that provide canned answers to calls made during the test.",
          "This entry's recorded runs use a consumer, order-web, and a provider, order-api, written in TypeScript. order-web reads totalCents from GET /orders/42 to show the amount. Release v2 of order-api renamed totalCents to amountCents and updated its tests with it. Against v2, order-api's 5 unit tests and order-web's 2 tests with a stub all passed. The real call showed NaN KRW instead of 129.00 KRW.",
        ],
        note: {
          kind: "limit",
          text: "A stub keeps the answer from the day it was written, and nothing ties it to the provider's next release. So what if both services were started and really called? That is an **end-to-end test**.",
        },
      },
      {
        keyword: "End-to-end test",
        title: "Start both services and make the real call",
        scene: "real",
        body: [
          "An **end-to-end test** starts every service involved and checks with real calls. In the recorded runs, calling v2 from order-web failed 1 of 2 tests and caught the rename.",
          "It runs only while both services are up at the same time. The Practical Test Pyramid says end-to-end tests are notoriously flaky, need a lot of maintenance and run slowly, and running them locally means starting all your microservices. The GOV.UK Pay team found end-to-end tests with every service in Docker Compose time-consuming and resource intensive.",
        ],
        note: {
          kind: "cost",
          text: "The check is exact, but it needs the whole environment. So what if the stub stayed, and a separate test only checked that it still answers like the real service? Fowler calls this a **contract test**.",
        },
      },
      {
        keyword: "Contract test",
        title: "Check that the stub answers like the real service",
        scene: "stubcheck",
        body: [
          "Fowler's **contract test** checks that all calls against your test doubles return the same results as a call to the external service would. A failure means you need to update the doubles, and probably your code to take the service contract change into account. Fowler writes that these tests need not run in the regular deployment pipeline, and often once a day is plenty. A failure should trigger a task to get things consistent again rather than break the build.",
          "In the recorded runs, the check that compared the stub's answers with the running order-api failed 1 of 2 against v2 and against v4. It passed against v3, which only dropped createdAt, because fields the stub doesn't have are not checked.",
        ],
        note: {
          kind: "limit",
          text: "The check runs against a provider that is already up, and the provider doesn't know who reads which field. So what if the consumer handed its expectations over in a file, for the provider to check before it deploys? That is a **consumer-driven contract**.",
        },
      },
      {
        keyword: "Consumer-driven contract",
        title: "Verify the consumer's expectations in the provider's build",
        scene: "pact",
        body: [
          "Ian Robinson describes **consumer-driven contracts** as provider contracts that emerge to meet consumer expectations. Unit tests that assert each expectation enforce the contracts automatically with each build, and the provider has immediate insight into a breaking change. Citing the [robustness principle](postels-law), he writes that receivers should implement just enough validation.",
          "Pact is a tool for doing this in code. The consumer test fires a real request at a mock provider created by Pact, and when the tests finish Pact writes a pact file describing each interaction. In the recorded runs the file was Pact specification 4.0, 1,619 bytes, with 1 interaction holding only the fields order-web reads: currency, id and totalCents.",
          "The provider runs **provider verification** in its own build: each request in the file is sent to the provider and the actual response is compared with the minimal expected response. In the recorded runs, verification failed only against v2, with Actual map is missing the following keys: totalCents. v3, which dropped createdAt, passed. As the Pact docs put it, only the parts of the communication the consumer actually uses get tested.",
        ],
        note: {
          kind: "limit",
          text: "The contract holds only the interactions the consumer wrote as tests. What about a call the consumer makes but never wrote into the contract?",
        },
      },
      {
        keyword: "can-i-deploy",
        title: "What the contract leaves out, and what sharing it costs",
        scene: "gap",
        body: [
          "order-web makes two calls, fetching an order and cancelling it, and the pact file covers only the fetch. v4 renamed status to state in the cancel answer. In the recorded runs, v4 passed Pact verification and the real cancel call showed order 42: undefined. The stub check in the earlier chapter caught v4, because the stub also answered the cancel.",
          "A contract has costs. In the recorded runs, the @pact-foundation packages in node_modules, native library included, took 14,524 KB, and the median vitest duration against v2 was 226 ms for Pact verification and 23 ms for order-api's unit tests. These numbers are local runs on one machine. Between teams the file has to be shared, and the Pact Broker's **can-i-deploy** checks for a successful verification between the version about to be deployed and the versions in that environment, exiting with 0 or 1.",
          "The GOV.UK Pay team named circular dependencies between consumer and provider builds as their most complex problem, and advises adding each piece to the pipeline incrementally. Robinson also writes that the pattern adds complexity and protocol dependence, and is not a cure-all for breaking changes.",
        ],
      },
    ],
  },
};
