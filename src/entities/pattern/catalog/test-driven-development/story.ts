import type { SceneId } from "@/entities/pattern/catalog/test-driven-development/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/test-driven-development.tsv
// 기록한 실행: research/verify/test-driven-development/run.sh (results.tsv, recordedRuns.ts).
// 볼링 카타는 이 항목을 위해 만든 예이고, 실행은 한 머신의 로컬 실행입니다.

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
        term: "테스트 목록",
        gloss: "구현을 시작하기 전에 다룰 동작의 시나리오를 적어 둔 목록입니다.",
      },
      {
        term: "레드-그린-리팩터",
        gloss:
          "실패하는 테스트를 쓰고, 그 테스트가 통과할 때까지 코드를 쓰고, 구조를 정리하는 TDD의 한 바퀴입니다.",
      },
      {
        term: "자체 테스트 코드",
        gloss: "명령 하나로 돌릴 수 있고, 코드가 깨지면 스스로 실패하는 테스트를 갖춘 코드입니다.",
      },
      {
        term: "깨지기 쉬운 테스트",
        gloss: "버그를 만들지 않은 무관한 코드 변경에도 실패하는 테스트입니다.",
      },
      {
        term: "테스트 커버리지",
        gloss: "테스트가 실행한 코드의 줄이나 분기가 전체에서 차지하는 비율입니다.",
      },
    ],
    chapters: [
      {
        keyword: "테스트 목록",
        title: "만들 동작을 테스트 목록으로 적기",
        scene: "list",
        body: [
          "테스트 주도 개발(TDD)은 테스트를 써서 개발을 이끄는 기법입니다. Martin Fowler는 Kent Beck이 1990년대 후반 익스트림 프로그래밍의 일부로 발전시켰다고 적고, 세 단계 앞에 테스트 케이스 목록부터 쓰는 중요한 첫 단계가 있다고 설명합니다. Beck은 2023년 글 Canon TDD에서 그 첫 단계를 다룰 시나리오의 **테스트 목록**을 쓰는 일로 정리합니다.",
          "이 항목의 기록은 설명을 위해 만든 예입니다. 볼링 점수 계산을 TypeScript와 Vitest로 한 단계씩 커밋하고, 커밋마다 테스트를 돌렸습니다. 첫 커밋은 코드 없이 목록 6개를 it.todo로 적었습니다. 목록을 줄여 가던 중 음수 핀을 거부해야 한다는 것을 알게 되어 7번째 항목을 더했습니다. Beck은 빨강에서 초록으로 가는 중 새 테스트가 필요하다는 것을 알면 목록에 더하라고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "목록은 아직 아무것도 확인하지 않습니다. Beck은 목록 전체를 한꺼번에 테스트로 바꾸는 것을 실수로 꼽습니다. 그렇다면 한 항목씩 어떻게 코드로 옮길까요? 그 한 바퀴가 **레드-그린-리팩터**입니다.",
        },
      },
      {
        keyword: "레드-그린-리팩터",
        title: "실패하는 테스트 하나, 통과시키는 코드, 구조 정리를 반복하기",
        scene: "cycle",
        body: [
          "**레드-그린-리팩터**는 Fowler가 정리한 TDD의 세 단계입니다. 다음 기능의 테스트를 쓰고, 테스트가 통과할 때까지 기능 코드를 쓰고, 새 코드와 기존 코드를 잘 짜인 구조로 리팩터링합니다. Beck은 테스트를 쓰면서 동작을 어떻게 부를지(인터페이스)를 정하고, 리팩터링 단계에서야 어떻게 구현할지를 정한다고 구분합니다.",
          "기록한 카타는 커밋 17개였습니다. 실패하는 테스트를 더한 커밋 6개, 통과시킨 커밋 6개, 리팩터링 3개, 목록 1개, 처음부터 통과한 테스트 1개입니다. 첫 빨강은 컴파일만 되도록 예외를 던지게 둔 함수였고, 첫 초록은 0을 돌려주는 한 줄이었습니다. 다음 테스트(모두 1핀이면 20점)가 0을 20으로 바꾸게 했습니다. 퍼펙트 게임 300점 테스트는 스트라이크를 구현한 뒤 더하자 코드를 고치지 않고 처음부터 통과했습니다. 테스트가 요구한 만큼만 코드를 쓰는 방식은 [YAGNI](yagni)와 같은 방향입니다.",
        ],
        note: {
          kind: "cost",
          text: "Fowler는 TDD를 망치는 가장 흔한 방법이 세 번째 단계인 리팩터링을 빼먹는 것이라고 씁니다. 리팩터링은 테스트가 지켜 줄 때만 안전합니다. 나중에 구조를 크게 바꿀 때 이 테스트들은 무엇을 잡을까요?",
        },
      },
      {
        keyword: "자체 테스트 코드",
        title: "나중의 리팩터링에서 실수를 잡기",
        scene: "safety",
        body: [
          "Fowler는 TDD의 가장 뚜렷한 이득으로 **자체 테스트 코드**를 듭니다. 목록이 빈 뒤 점수 계산을 인덱스 반복문에서 프레임 목록으로 다시 썼습니다. 첫 시도는 스트라이크 보너스를 다음 프레임의 굴림에서 가져왔습니다. 다음 프레임도 스트라이크면 굴림이 하나뿐이고, 10번째 프레임의 보너스 굴림은 프레임이 아니라서 빠집니다.",
          "기록한 실행에서 동작 테스트 7개 가운데 퍼펙트 게임 하나가 300 대신 190을 받아 실패했고, 나머지 6개는 통과했습니다. 스트라이크 하나만 있는 테스트는 다음 프레임이 일반 프레임이라 실수를 지나쳤습니다. 보너스를 프레임 뒤의 굴림에서 가져오게 고치자 동작 테스트 7개가 모두 통과했습니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 리팩터링에서 동작은 그대로인데도 실패한 테스트가 2개 더 있었습니다. 무엇을 확인하던 테스트였을까요?",
        },
      },
      {
        keyword: "깨지기 쉬운 테스트",
        title: "구현에 묶인 테스트가 함께 깨지는 대가",
        scene: "brittle",
        body: [
          "카타 중간의 리팩터링에서 isSpare와 isStrike를 꺼내며, 테스트하려고 export하고 각각 테스트를 붙였습니다. 이 항목이 비교를 위해 일부러 넣은 테스트입니다. 프레임 목록으로 다시 쓰자 두 함수가 사라졌고, 동작 테스트 7개가 모두 통과한 커밋에서 이 두 테스트는 함수를 찾지 못해 실패했습니다. 고칠 버그는 없었고, 마지막 커밋은 두 테스트를 지웠습니다.",
          "Software Engineering at Google은 버그를 만들지 않은 무관한 변경에 실패하는 테스트를 **깨지기 쉬운 테스트**라고 부르고, 순수한 리팩터링에서는 테스트가 바뀌지 않아야 한다고 씁니다. 사용자가 부르는 방식대로 공개 API를 통해 테스트하고, 결과에 이른 과정보다 결과를 확인하라고 권합니다. 2014년 Is TDD Dead? 대화에서 David Heinemeier Hansson은 목을 많이 쓰는 TDD가 격리된 단위 테스트를 위해 설계를 해친다고 비판했고, Beck은 목을 거의 쓰지 않으며 목을 쓰는 사람들이 리팩터링을 어려워한다고 걱정했습니다.",
        ],
        note: {
          kind: "cost",
          text: "테스트가 구현에 묶일수록 리팩터링마다 테스트도 고쳐야 합니다. 남은 동작 테스트 7개는 모든 분기를 지납니다. 그러면 놓치는 것이 없을까요?",
        },
      },
      {
        keyword: "테스트 커버리지",
        title: "분기를 모두 지나도 남는 빈틈",
        scene: "mutants",
        body: [
          "마지막 코드의 v8 **테스트 커버리지**는 분기 14개 중 14개, 줄 17개 중 17개였습니다. 같은 테스트를 손으로 만든 변이 8개에 돌렸습니다. 변이는 비교 연산자나 상수 하나를 바꾼 코드입니다. 테스트는 8개 중 6개를 잡았습니다. 굴림 상한을 10에서 11로 바꾼 변이는 11핀 굴림을 넣는 테스트가 없어 살아남았습니다. 굴림이 끝나면 멈추는 조건을 지운 변이는 빈 프레임을 0점으로 더할 뿐이라, 어떤 입력에서도 결과가 같아 테스트로 잡을 수 없는 변이였습니다.",
          "Fowler는 커버리지가 테스트하지 않은 부분을 찾는 데 쓸모 있지만 테스트가 얼마나 좋은지를 말하는 수치로는 쓸모가 적다고 씁니다. TDD는 좋은 테스트를 얻는 데 아주 유용하지만 충분하지는 않은 도구라고 봅니다. 이 기록은 한 사람이 한 카타를 한 번 친 것이라 생산성이나 결함률을 재지 않습니다. Nagappan 등의 2008년 연구에서 TDD를 쓴 Microsoft 세 팀과 IBM 한 팀은 출시 전 결함 밀도가 40에서 90% 낮았고, 관리자들은 개발 시간이 15에서 35% 늘었다고 추정했습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Test list",
        gloss: "A list of the behaviour scenarios to cover, written before any implementation.",
      },
      {
        term: "Red-green-refactor",
        gloss:
          "One turn of TDD: write a failing test, write code until it passes, then clean up the structure.",
      },
      {
        term: "Self-testing code",
        gloss:
          "Code with tests that run on one command and fail on their own when the code breaks.",
      },
      {
        term: "Brittle test",
        gloss:
          "A test that fails in the face of an unrelated change to production code that introduces no bug.",
      },
      {
        term: "Test coverage",
        gloss: "The share of lines or branches of the code that the tests executed.",
      },
    ],
    chapters: [
      {
        keyword: "Test list",
        title: "Write the behaviour down as a test list",
        scene: "list",
        body: [
          "Test-Driven Development (TDD) is a technique for building software that guides development by writing tests. Martin Fowler writes that Kent Beck developed it in the late 1990s as part of Extreme Programming, and that before its three steps comes a vital initial step: writing out a list of test cases. In his 2023 post Canon TDD, Beck puts that first step as writing a **test list** of the scenarios to cover.",
          "This entry's record is a constructed example. A bowling score was built in TypeScript with Vitest, committed one step at a time, with the suite run after every commit. The first commit held no code, only six items as it.todo. Partway through, the need to reject a negative roll came up and became a seventh item. Beck writes that when you discover the need for a new test going from red to green, you add it to the list.",
        ],
        note: {
          kind: "limit",
          text: "A list checks nothing yet. Beck names converting every item into a test up front as a mistake. So how does one item at a time become code? That turn is **red-green-refactor**.",
        },
      },
      {
        keyword: "Red-green-refactor",
        title: "One failing test, code that passes it, a cleanup, again",
        scene: "cycle",
        body: [
          "**Red-green-refactor** is how Fowler summarizes TDD's three steps: write a test for the next bit of functionality, write the functional code until the test passes, then refactor new and old code to make it well structured. Beck separates the decisions: writing the test settles how a behaviour is invoked (the interface), and only the refactoring step settles how it is implemented.",
          "The recorded kata took 17 commits: 6 adding a failing test, 6 making it pass, 3 refactors, 1 list and 1 test that passed on its first run. The first red was a function that only threw, there so the test would compile, and the first green was a single line returning 0. The next test (every roll one pin, 20 points) is what turned 0 into 20. The perfect game test, added after strikes worked, passed at once without a code change. Writing only the code a test asks for points the same way as [YAGNI](yagni).",
        ],
        note: {
          kind: "cost",
          text: "Fowler writes that the most common way to screw up TDD is neglecting the third step, the refactoring. Refactoring is only safe while tests guard it. When the structure changes a lot later, what do these tests catch?",
        },
      },
      {
        keyword: "Self-testing code",
        title: "Catch the mistake in a later refactor",
        scene: "safety",
        body: [
          "Fowler names **self-testing code** as TDD's most obvious benefit. Once the list was empty, the score was rewritten from an index loop to a list of frames. The first try took a strike's bonus from the next frame's rolls. When the next frame is a strike too, it holds only one roll, and the tenth frame's bonus rolls are lost because they are not a frame.",
          "In the recorded run one of the 7 behaviour tests, the perfect game, failed with 190 instead of 300; the other 6 passed. The single strike test missed the mistake because the frame after its strike is an open one. Taking the bonus from the rolls after the frame made all 7 behaviour tests pass.",
        ],
        note: {
          kind: "limit",
          text: "The same refactor failed 2 more tests even though the behaviour stayed the same. What were they checking?",
        },
      },
      {
        keyword: "Brittle test",
        title: "Tests tied to the implementation break with it",
        scene: "brittle",
        body: [
          "A refactor during the kata extracted isSpare and isStrike, exported them to test them, and gave each a test. The entry added these tests on purpose, for the comparison. Rewriting to a list of frames removed both functions, and in the commit where all 7 behaviour tests passed these 2 failed because the functions were gone. There was no bug to fix, and the last commit deleted the two tests.",
          "Software Engineering at Google calls a test that fails in the face of an unrelated change introducing no real bug a **brittle test**, and says pure refactorings should not need test changes. It advises testing through public APIs, the way users invoke the code, and checking the result rather than how the code arrived at it. In the 2014 Is TDD Dead? conversations, David Heinemeier Hansson criticized mock-heavy TDD for damaging design for the sake of isolated unit tests, and Beck said he rarely uses mocks and worried that those who do often find refactoring difficult.",
        ],
        note: {
          kind: "cost",
          text: "The more tests are tied to the implementation, the more every refactor has to change tests too. The 7 behaviour tests left pass through every branch. Does that mean nothing slips by?",
        },
      },
      {
        keyword: "Test coverage",
        title: "Every branch covered, gaps still left",
        scene: "mutants",
        body: [
          "The final code's v8 **test coverage** was 14 of 14 branches and 17 of 17 lines. The same tests ran against 8 hand-made mutants, each the code with one comparison or constant changed. The tests caught 6 of the 8. Raising the roll limit from 10 to 11 survived because no test rolls 11 pins. Removing the stop at the end of the rolls only adds empty frames worth 0, so it gives the same result for every input and no test could catch it.",
          "Fowler writes that test coverage is useful for finding untested parts of a codebase but of little use as a numeric statement of how good the tests are. He calls TDD a very useful, but certainly not sufficient, tool for getting good tests. This record is one person playing one kata once, so it measures neither productivity nor defect rates. In a 2008 study by Nagappan and colleagues, three Microsoft teams and one IBM team using TDD had 40 to 90 percent lower pre-release defect density, and management estimated that development took 15 to 35 percent longer.",
        ],
      },
    ],
  },
};
