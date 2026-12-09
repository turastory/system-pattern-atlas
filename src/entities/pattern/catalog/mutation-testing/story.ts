import type { SceneId } from "@/entities/pattern/catalog/mutation-testing/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/mutation-testing.tsv
// 기록한 실행: research/verify/mutation-testing/run.sh (results.tsv, recordedRuns.ts). lab은 만든 예입니다.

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
        term: "코드 커버리지",
        gloss: "테스트가 실행한 코드의 비율입니다. 줄, 문장, 분기 단위로 잽니다.",
      },
      {
        term: "뮤턴트",
        gloss:
          "연산자나 조건을 하나 바꿔 일부러 결함을 넣은 코드입니다. 테스트가 실패하면 죽고, 통과하면 살아남습니다.",
      },
      {
        term: "뮤테이션 점수",
        gloss: "유효한 뮤턴트 가운데 테스트가 잡은(killed와 timeout) 비율입니다.",
      },
      {
        term: "동치 뮤턴트",
        gloss: "문법은 다르지만 원래 코드와 의미가 같아 어떤 테스트로도 죽일 수 없는 뮤턴트입니다.",
      },
      {
        term: "증분 뮤테이션",
        gloss:
          "바뀐 코드와 테스트에 해당하는 뮤턴트만 다시 시험하고 나머지는 이전 결과를 쓰는 방식입니다.",
      },
    ],
    chapters: [
      {
        keyword: "코드 커버리지",
        title: "줄 커버리지 100%로 테스트 재기",
        scene: "coverage",
        body: [
          "이 항목의 lab은 설명을 위해 만든 예입니다. 장바구니 모듈 cart.ts에는 5만 원부터 무료 배송, 회원 배송비 할인, 최대 50% 쿠폰이라는 규칙 셋이 있습니다. 약한 테스트 4개는 모든 줄을 실행하지만, 결과가 0보다 큰지, 숫자인지처럼 대략적인 모양만 확인합니다.",
          "기록한 실행에서 vitest의 v8 **코드 커버리지**(code coverage)는 줄, 문장, 분기, 함수 모두 100%였습니다. PIT 문서는 줄, 문장, 분기 같은 전통적인 커버리지가 테스트가 어떤 코드를 실행했는지만 잰다고 적습니다. Google의 Petrović와 Ivanković도 문장이 실행되더라도 그 결과를 어서션하지 않는 경우가 많아 커버리지만으로는 오해할 수 있다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "실행했다는 사실은 결과가 틀렸을 때 테스트가 실패한다는 뜻이 아닙니다. 코드를 일부러 틀리게 바꿔 보면 어떨까요? 이것이 뮤테이션 테스트입니다.",
        },
      },
      {
        keyword: "뮤턴트",
        title: "코드를 일부러 바꿔 테스트가 잡는지 보기",
        scene: "weak",
        body: [
          "Stryker는 코드에 변경을 넣은 **뮤턴트**(mutant)를 만들고 뮤턴트마다 테스트를 돌립니다. 테스트가 실패하면 그 뮤턴트는 죽고(killed), 모두 통과하면 살아남습니다(survived). 변이 연산자는 >=를 >로 바꾸는 EqualityOperator, 조건을 false로 바꾸는 ConditionalExpression, +를 -로 바꾸는 ArithmeticOperator, 문자열을 비우는 StringLiteral 등입니다.",
          "기록한 실행에서 StrykerJS 10.1.1은 cart.ts에 뮤턴트 29개를 만들었고, 약한 테스트는 20개를 죽이고 9개를 살렸습니다. **뮤테이션 점수**(mutation score)는 잡은 뮤턴트를 유효한 뮤턴트로 나눈 값이라 68.97%였습니다. 살아남은 9개 가운데 4개는 경계를 한 칸 옮긴 EqualityOperator였고, 2개는 *를 /로, +를 -로 바꾼 ArithmeticOperator였습니다.",
        ],
        note: {
          kind: "limit",
          text: "살아남은 뮤턴트마다 빠진 테스트가 하나씩 있다는 뜻입니다. 그 자리를 채우면 점수는 어디까지 오를까요?",
        },
      },
      {
        keyword: "뮤테이션 점수",
        title: "살아남은 뮤턴트마다 테스트 보강하기",
        scene: "strong",
        body: [
          "보강한 테스트 5개는 같은 경우에 정확한 값을 확인하고, 49,999원과 50,000원처럼 경계 양쪽 값을 넣고, 오류 메시지까지 맞춰 봅니다. 줄 커버리지는 그대로 100%였지만, 기록한 실행에서 뮤턴트 29개 중 28개가 죽어 점수가 96.55%가 되었습니다.",
          "이 항목의 stryker.config.json은 thresholds.break를 75로 둡니다. Stryker 문서대로 점수가 break보다 낮으면 Stryker가 종료 코드 1로 끝나므로, 약한 테스트(68.97%)의 실행은 실패했고 보강한 테스트(96.55%)의 실행은 통과했습니다.",
        ],
        note: {
          kind: "limit",
          text: "하나는 끝까지 살아남았습니다. line.qty <= 0을 < 0으로 바꾼 뮤턴트입니다. 이 뮤턴트를 죽이는 테스트는 무엇일까요?",
        },
      },
      {
        keyword: "동치 뮤턴트",
        title: "죽일 수 없는 동치 뮤턴트 표시하기",
        scene: "equivalent",
        body: [
          "수량 0인 줄은 원래 코드에서 건너뛰고, 뮤턴트에서는 0원을 더합니다. 어느 쪽이든 합계가 같으므로 어떤 테스트로도 이 뮤턴트를 죽일 수 없습니다. 이런 **동치 뮤턴트**(equivalent mutant)는 문법은 다르지만 의미가 같은 프로그램이고, Google 논문은 동치 여부를 판정하는 문제가 결정 불가능하다고 적습니다.",
          "Stryker는 // Stryker disable next-line EqualityOperator: 이유 형식의 주석으로 그 뮤턴트를 ignored로 표시하게 하고, ignored는 점수에 들어가지 않습니다. 기록한 실행에서 이 주석을 단 cart.ts는 27개가 죽고 2개가 ignored가 되어 점수 100%였습니다. 주석은 변이 연산자 이름 단위로 끄기 때문에, 보강한 테스트가 죽이던 같은 줄의 다른 EqualityOperator 뮤턴트(<=를 >로)까지 함께 꺼졌습니다. Google의 2021년 논문은 개발자들이 처음 보고된 뮤턴트의 85%를 비생산적이라고 분류했다고 적고, 동치이거나 죽일 수는 있어도 테스트를 더해 봐야 나아지지 않는 뮤턴트를 그렇게 부릅니다.",
        ],
        note: {
          kind: "cost",
          text: "뮤턴트마다 테스트를 다시 돌려야 합니다. 코드베이스가 커지면 이 비용을 어떻게 감당할까요?",
        },
      },
      {
        keyword: "증분 뮤테이션",
        title: "바뀐 코드만 변이하기",
        scene: "cost",
        body: [
          "기록한 실행에서 보강한 테스트를 vitest로 한 번 돌리는 데 0.7초, Stryker 전체 실행에 2.9초가 걸렸습니다. Stryker는 준비 실행(dry run)으로 테스트마다 어떤 뮤턴트를 덮는지 기록해 뮤턴트당 평균 1.17개 테스트만 돌렸습니다. 같은 설정의 incremental로 아무것도 바꾸지 않고 다시 돌리자 29개 결과를 모두 재사용했고, 준비 실행은 매번 하므로 1.9초가 걸렸습니다. Stryker 문서는 증분 모드가 변이 대상 파일과 테스트 파일 밖의 변경, 예를 들어 의존성 업데이트는 감지하지 않는다고 적습니다.",
          "Google은 **증분 뮤테이션**(incremental mutation)을 [리뷰](code-review) 단위로 합니다. 리뷰 중인 diff에서 커버되고 로그 문처럼 의미 없는(arid) 줄이 아닌 곳만, 줄마다 뮤턴트 하나씩 만들어 살아남은 것을 리뷰 화면에 띄웁니다. 2018년 논문은 이 방식이 6,000명의 엔지니어에게 쓰이고, 개발자 피드백으로 유용하다는 응답이 20%에서 80%로 올랐다고 보고합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Code coverage",
        gloss: "The share of code the tests executed, measured by line, statement or branch.",
      },
      {
        term: "Mutant",
        gloss:
          "A copy of the code with one deliberate fault, such as a changed operator or condition. It is killed when a test fails and survives when all pass.",
      },
      {
        term: "Mutation score",
        gloss: "The share of valid mutants that the tests detected (killed or timed out).",
      },
      {
        term: "Equivalent mutant",
        gloss:
          "A mutant that is syntactically different from the original but means the same, so no test can kill it.",
      },
      {
        term: "Incremental mutation",
        gloss:
          "Testing again only the mutants that changed code and tests affect, and reusing earlier results for the rest.",
      },
    ],
    chapters: [
      {
        keyword: "Code coverage",
        title: "Measure tests by 100% line coverage",
        scene: "coverage",
        body: [
          "This entry's lab is a constructed example. The cart module cart.ts has three rules: free shipping from 50,000 won, a lower shipping fee for members, and a coupon of at most 50%. A weak suite of 4 tests runs every line but checks only the rough shape of each result, such as whether it is above 0 or is a number.",
          "In the recorded run, vitest's v8 **code coverage** was 100% for lines, statements, branches and functions. The PIT docs note that traditional test coverage (line, statement, branch) measures only which code is executed by your tests. Petrović and Ivanković of Google write that coverage alone might be misleading, as in many cases statements are covered but their consequences not asserted upon.",
        ],
        note: {
          kind: "limit",
          text: "Running a line doesn't mean a test fails when its result is wrong. What if we changed the code on purpose and watched? That is mutation testing.",
        },
      },
      {
        keyword: "Mutant",
        title: "Change the code on purpose and see whether a test notices",
        scene: "weak",
        body: [
          "Stryker creates **mutants**, copies of the code with a change inserted, and runs the tests against each. If a test fails, the mutant is killed; if all pass, it survived. Its mutators include EqualityOperator (>= to >), ConditionalExpression (a condition to false), ArithmeticOperator (+ to -) and StringLiteral (a string emptied).",
          "In the recorded run, StrykerJS 10.1.1 created 29 mutants in cart.ts; the weak suite killed 20 and let 9 survive. The **mutation score**, detected mutants divided by valid mutants, was 68.97%. Of the 9 survivors, 4 were EqualityOperator mutants that moved a boundary by one step and 2 were ArithmeticOperator mutants that turned * into / and + into -.",
        ],
        note: {
          kind: "limit",
          text: "Each surviving mutant points at a missing test. How far does the score go once those gaps are filled?",
        },
      },
      {
        keyword: "Mutation score",
        title: "Add a test for each surviving mutant",
        scene: "strong",
        body: [
          "The strengthened suite of 5 tests checks exact values for the same cases, puts values on both sides of each boundary such as 49,999 and 50,000, and matches the error message. Line coverage stayed at 100%, but in the recorded run 28 of the 29 mutants were killed, for a score of 96.55%.",
          "This entry's stryker.config.json sets thresholds.break to 75. As the Stryker docs describe, a score below break makes Stryker exit with code 1, so the run with the weak suite (68.97%) failed and the run with the strengthened suite (96.55%) passed.",
        ],
        note: {
          kind: "limit",
          text: "One survived anyway: the mutant that turned line.qty <= 0 into < 0. Which test would kill it?",
        },
      },
      {
        keyword: "Equivalent mutant",
        title: "Mark the equivalent mutant no test can kill",
        scene: "equivalent",
        body: [
          "The original code skips a line with quantity 0, and the mutant adds 0 won for it. The sum is the same either way, so no test can kill this mutant. Such an **equivalent mutant** is a program syntactically different from the original but semantically equivalent to it, and the Google paper notes that the question of equivalence is undecidable.",
          "Stryker lets a comment of the form // Stryker disable next-line EqualityOperator: reason mark the mutant as ignored, and ignored mutants don't count toward the score. In the recorded run, cart.ts with this comment had 27 mutants killed and 2 ignored, for a score of 100%. The comment turns off a mutator by name, so it also turned off the other EqualityOperator mutant on that line (<= to >), which the strengthened suite had killed. Google's 2021 paper reports that developers initially classified 85% of reported mutants as unproductive, meaning equivalent, or killable but not worth a test.",
        ],
        note: {
          kind: "cost",
          text: "Every mutant needs the tests run again. How do you pay for that as the codebase grows?",
        },
      },
      {
        keyword: "Incremental mutation",
        title: "Mutate only the code that changed",
        scene: "cost",
        body: [
          "In the recorded run, one vitest run of the strengthened suite took 0.7 s and a full Stryker run 2.9 s. Stryker's initial test run (dry run) records which tests cover which mutant, so it ran 1.17 tests per mutant on average. Run again with incremental and nothing changed, it reused all 29 results and still took 1.9 s, because the dry run happens every time. The Stryker docs note that incremental mode does not detect changes outside mutated and test files, such as dependency updates.",
          "Google does **incremental mutation** per [code review](code-review). For each diff under review, it mutates only lines that are covered and not arid, such as logging statements, at most one mutant per line, and surfaces the survivors in the review. The 2018 paper reports use by 6,000 engineers and reported usefulness rising from 20% to 80% through developer feedback.",
        ],
      },
    ],
  },
};
