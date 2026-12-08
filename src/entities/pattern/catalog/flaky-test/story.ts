import type { SceneId } from "@/entities/pattern/catalog/flaky-test/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/flaky-test.tsv
// 기록한 실행: research/verify/flaky-test/run.sh, run-retry.sh (results.tsv, retry.tsv,
// recordedRuns.ts). lab은 만든 예입니다.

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
        term: "불안정한 테스트",
        gloss: "코드가 바뀌지 않았는데 같은 테스트가 통과와 실패를 오가는 테스트입니다.",
      },
      {
        term: "순서 의존",
        gloss: "테스트가 공유 상태를 남기거나 기대해, 실행 순서에 따라 결과가 달라지는 경우입니다.",
      },
      {
        term: "재시도",
        gloss: "실패한 테스트를 같은 코드로 다시 돌려 한 번이라도 통과하면 통과로 보는 방식입니다.",
      },
      {
        term: "격리",
        gloss: "불안정한 테스트를 빌드를 막는 경로에서 빼고, 고칠 일을 버그로 남기는 방식입니다.",
      },
      {
        term: "결정적 테스트",
        gloss: "같은 코드에서 몇 번을 어떤 순서로 돌려도 같은 결과를 내는 테스트입니다.",
      },
    ],
    chapters: [
      {
        keyword: "불안정한 테스트",
        title: "같은 코드에서 통과와 실패를 오가는 테스트",
        scene: "runs",
        body: [
          "Google은 같은 코드에서 통과와 실패를 모두 보이는 테스트 결과를 flaky라고 정의합니다. 이 항목의 lab은 설명을 위해 만든 예로, Luo 등이 꼽은 원인을 하나씩 담은 vitest 테스트를 둡니다. 25ms에서 52.5ms 걸리는 작업을 50ms 기다린 뒤 확인하는 테스트, 포트 4318을 여는 두 테스트 파일, 무작위 id로 쿠폰 코드를 만드는 테스트, replica를 무작위로 고르는 테스트, 모듈 수준 레지스트리가 비어 있는지 확인하는 테스트입니다.",
          "코드를 바꾸지 않고 200번 돌린 기록에서 sleep 테스트는 11번, 포트 테스트는 33번과 34번, 무작위 id 테스트는 5번, replica 테스트는 10번 실패했고, 200번 중 84번은 어떤 테스트든 실패했습니다. 횟수는 한 컴퓨터에서 한 번 기록한 값이고, 특히 포트 충돌은 호스트 부하에 따라 달라집니다. Luo 등의 분석에서 **불안정한 테스트**(flaky test)의 78%는 처음 쓸 때부터 불안정했습니다.",
        ],
        note: {
          kind: "limit",
          text: "레지스트리 테스트는 200번 모두 통과했습니다. 그렇다면 이 테스트는 안정적일까요? 실행 순서를 바꿔 보면 답이 달라집니다.",
        },
      },
      {
        keyword: "순서 의존",
        title: "실행 순서와 반복에 따라 갈리는 결과",
        scene: "order",
        body: [
          "레지스트리 테스트는 vitest 기본 순서로 200번 모두 통과했고, --sequence.shuffle로 시드 1부터 200까지 돌리자 104번 실패했습니다. 다른 테스트가 레지스트리에 쿠폰을 먼저 넣으면 비어 있다는 확인이 깨집니다. Go로 옮긴 같은 테스트는 go test -count=200에서 199번, -shuffle=1부터 200까지에서 97번 실패했습니다. 반복하면 첫 실행이 남긴 상태가 다음 실행에 그대로 남기 때문입니다.",
          "Luo 등은 이런 **순서 의존**(test order dependency)이 제대로 준비하거나 정리하지 않은 공유 상태에서 생긴다고 설명합니다. 메모리의 정적 필드도, 파일과 DB 같은 외부 자원도 공유 상태가 됩니다. 프로세스에 하나뿐인 [싱글턴](singleton)이 그 예입니다. Google은 테스트 1,000개짜리 프로젝트에서 1.5%가 flaky면 약 15개가 실패해 조사가 필요하고, CI에서 통과에서 실패로 바뀐 전환의 약 84%에 불안정한 테스트가 끼어 있다고 보고합니다.",
        ],
        note: {
          kind: "limit",
          text: "실패마다 원인을 조사하기에는 너무 많습니다. 실패한 테스트를 그냥 다시 돌리면 어떨까요?",
        },
      },
      {
        keyword: "재시도",
        title: "재시도로 빨간 빌드 넘기기",
        scene: "retry",
        body: [
          "Google은 실패한 테스트만 다시 돌리거나 자동으로 다시 돌리고, flaky로 표시한 테스트는 세 번 연속 실패할 때만 실패로 보고합니다. vitest에서는 retry 옵션이 같은 일을 합니다. lab의 replica 고르기 코드에는 replicas.length + 1을 곱하는 버그가 있어 약 21번에 1번 undefined를 돌려줍니다.",
          "이 파일만 200번 돌린 기록에서 **재시도**(retry)가 없는 테스트는 7번 실패했습니다. 같은 확인에 retry: 2를 둔 테스트는 12번 두 번째 이상 시도에서 통과했고, 실패는 0번이었습니다. 버그는 그대로입니다. Google은 이 방식이 오탐을 줄이지만 개발자가 자기 테스트의 불안정성을 무시하게 만들고, 15분짜리 통합 테스트가 깨지면 세 번, 45분 뒤에야 드러난다고 씁니다.",
        ],
        note: {
          kind: "cost",
          text: "재시도는 실제 버그를 통과로 바꿉니다. 그렇다면 흔들리는 테스트를 빌드에서 빼고 따로 추적하면 어떨까요?",
        },
      },
      {
        keyword: "격리",
        title: "흔들리는 테스트를 격리하고 추적하기",
        scene: "quarantine",
        body: [
          "Google의 도구는 테스트의 불안정성을 지켜보다가 너무 높으면 자동으로 **격리**(quarantine)합니다. 격리한 테스트는 빌드를 막는 중요 경로에서 빠지고, 개발자에게 불안정성을 줄이라는 버그가 등록됩니다. 다른 도구는 테스트의 불안정성 수준이 바뀐 것을 감지해 그 변화를 일으킨 변경을 찾습니다.",
          "GitHub는 실패한 테스트를 같은 코드로 다시 돌려 불안정성을 자동으로 가려내고, 그 실패는 테스트 작성자만 신경 쓰도록 가두고, 영향이 큰 테스트는 최근에 바꾼 사람에게 이슈로 배정했습니다. 불안정한 테스트 때문에 빨간 빌드를 겪는 커밋은 약 9%에서 0.5% 미만으로 줄었습니다.",
        ],
        note: {
          kind: "cost",
          text: "Google은 격리가 실제 경쟁 조건이나 다른 버그를 쉽게 가릴 수 있다고 적습니다. 남는 길은 원인을 고치는 것입니다.",
        },
      },
      {
        keyword: "결정적 테스트",
        title: "원인을 고쳐 결정적으로 만들기",
        scene: "fixed",
        body: [
          "Luo 등의 표본에서 비동기 대기의 54%는 waitFor로 작업이 끝나기를 기다리게 해 고쳤고, 순서 의존의 74%는 테스트 사이에 공유 상태를 정리해 고쳤습니다. 수정의 24%는 테스트 대상 코드를 고쳤고, 그중 94%가 버그 수정이었습니다. Luo 등은 flaky 테스트를 그냥 지우거나 끄지 말라고 권합니다.",
          "lab의 after 상태는 sleep 대신 작업의 Promise를 기다리고, 테스트마다 레지스트리를 새로 만들고, 포트 0을 열어 운영체제가 고른 포트를 쓰고, replica 고르기에 난수 함수를 [테스트 대역](test-double)으로 넘겨 0과 0.999999를 확인합니다. 무작위 id 테스트는 경계 id를 고정했고, 그러자 36의 5제곱보다 작은 id가 6자가 안 되는 버그가 매번 드러나 padStart로 고쳤습니다. 기록에서 after는 --sequence.shuffle과 --retry=0으로 200번 모두 통과했고, Go 테스트는 -race -count=200 -shuffle=on -cpu 1,2,4로 세 GOMAXPROCS 값에서 200번씩, 테스트마다 600번 돌아 실패가 없었습니다. 이런 **결정적 테스트**(deterministic test)는 이 항목의 설정 예시처럼 순서를 섞고 재시도 없이 여러 번 돌리는 CI 단계로 지킵니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Flaky test",
        gloss: "A test that both passes and fails on the same, unchanged code.",
      },
      {
        term: "Test order dependency",
        gloss:
          "A test whose outcome depends on the order tests run in, because tests leave or expect shared state.",
      },
      {
        term: "Retry",
        gloss:
          "Running a failed test again on the same code and counting it as passed if any run passes.",
      },
      {
        term: "Quarantine",
        gloss: "Taking a flaky test off the path that blocks builds and filing a bug to fix it.",
      },
      {
        term: "Deterministic test",
        gloss:
          "A test that gives the same result on the same code however often and in whatever order it runs.",
      },
    ],
    chapters: [
      {
        keyword: "Flaky test",
        title: "A test that passes and fails on the same code",
        scene: "runs",
        body: [
          "Google defines a flaky test result as a test that exhibits both a passing and a failing result with the same code. This entry's lab is a constructed example with one vitest test per cause Luo et al. list: a test that checks work taking 25 to 52.5 ms after sleeping 50 ms, two test files that listen on port 4318, a test that builds a coupon code from a random id, a test that picks a replica at random, and a test that checks a module-level registry starts empty.",
          "In the recorded 200 runs on unchanged code, the sleep test failed 11 times, the port tests 33 and 34, the random id test 5 and the replica test 10, and 84 of the 200 runs had some failure. The counts come from one run on one machine, and the port collisions in particular vary with host load. In Luo et al.'s analysis, 78% of **flaky tests** were flaky the first time they were written.",
        ],
        note: {
          kind: "limit",
          text: "The registry test passed all 200 runs. Is it stable, then? Change the order the tests run in and the answer changes.",
        },
      },
      {
        keyword: "Test order dependency",
        title: "Results that depend on order and repetition",
        scene: "order",
        body: [
          "The registry test passed all 200 runs in vitest's default order and failed 104 of 200 with --sequence.shuffle and seeds 1 to 200. When another test puts a coupon into the registry first, the check that it is empty breaks. The same test in Go failed 199 times with go test -count=200 and 97 times over -shuffle=1 to 200, because a repeat finds the state the first run left.",
          "Luo et al. explain that **test order dependency** arises when tests depend on shared state that is not properly set up or cleaned, in memory such as static fields or in an external resource such as files or databases. A [singleton](singleton), one per process, is such state. Google writes that with 1,000 tests and 1.5% flaky results, about 15 tests will likely fail and need investigation, and that about 84% of the pass-to-fail transitions its CI observes involve a flaky test.",
        ],
        note: {
          kind: "limit",
          text: "That is too many failures to investigate one by one. What if failing tests were simply run again?",
        },
      },
      {
        keyword: "Retry",
        title: "Get past red builds by retrying",
        scene: "retry",
        body: [
          "Google can re-run only failing tests or re-run them automatically, and a test marked flaky reports a failure only if it fails 3 times in a row. In vitest, the retry option does the same. The lab's replica picker has a bug: it multiplies by replicas.length + 1, so it returns undefined about 1 time in 21.",
          "In 200 recorded runs of this file alone, the test without a **retry** failed 7 times. The same check with retry: 2 passed on a later attempt 12 times and failed 0 times. The bug is still there. Google writes that this reduces false positives but encourages developers to ignore flakiness in their own tests, and that a broken 15-minute integration test is discovered only after 3 executions, or 45 minutes.",
        ],
        note: {
          kind: "cost",
          text: "A retry turns a real bug into a pass. What if flaky tests were taken out of the build and tracked separately?",
        },
      },
      {
        keyword: "Quarantine",
        title: "Quarantine and track flaky tests",
        scene: "quarantine",
        body: [
          "Google has a tool that monitors the flakiness of tests and automatically **quarantines** a test whose flakiness is too high. Quarantining removes the test from the critical path and files a bug for developers to reduce the flakiness. Another tool detects changes in a test's flakiness level and works to identify the change that caused it.",
          "GitHub reran failing tests on the same code to detect flakiness automatically, contained those failures so that only the test's author was bothered, and assigned high-impact flaky tests as issues to the people who recently changed them. The share of commits with a red build caused by a flaky test fell from about 9% to under 0.5%.",
        ],
        note: {
          kind: "cost",
          text: "Google notes that quarantine could easily mask a real race condition or some other bug. What remains is to fix the cause.",
        },
      },
      {
        keyword: "Deterministic test",
        title: "Fix the cause and make the test deterministic",
        scene: "fixed",
        body: [
          "In Luo et al.'s sample, 54% of Async Wait flaky tests were fixed using waitFor, and 74% of order-dependent ones by cleaning the shared state between test runs. 24% of fixes modified the code under test, and 94% of those fixed a bug. Luo et al. advise that flaky tests should not simply be removed or disabled.",
          "The lab's after state awaits the work's Promise instead of sleeping, creates a new registry per test, listens on port 0 and uses the port the OS picked, and passes a random function to the replica picker as a [test double](test-double) to check 0 and 0.999999. The random id test now uses fixed boundary ids, which exposed every time that ids below 36 to the 5th power gave codes shorter than 6 characters; padStart fixed it. In the record, the after state passed all 200 runs with --sequence.shuffle and --retry=0, and the Go tests ran 200 times at each of three GOMAXPROCS values with -race -count=200 -shuffle=on -cpu 1,2,4, 600 runs per test, with no failure. Such a **deterministic test** is kept that way by a CI step that runs the tests many times in shuffled order with no retries, as in this entry's config example.",
        ],
      },
    ],
  },
};
