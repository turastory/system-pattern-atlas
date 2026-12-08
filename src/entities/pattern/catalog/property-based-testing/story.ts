import type { SceneId } from "@/entities/pattern/catalog/property-based-testing/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/property-based-testing.tsv
// 기록한 실행: research/verify/property-based-testing/run.sh (results.tsv, recordedRuns.ts)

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
        term: "예시 테스트",
        gloss: "개발자가 고른 입력 하나와 그 기대 출력을 적어 확인하는 테스트입니다.",
      },
      {
        term: "속성",
        gloss: "입력과 출력 사이에 모든 입력에 대해 성립해야 하는 관계입니다.",
      },
      {
        term: "생성기",
        gloss: "속성에 넣을 무작위 입력을 만드는 코드로, fast-check는 arbitrary라고 부릅니다.",
      },
      {
        term: "축소",
        gloss: "실패한 입력을 실패가 유지되는 한 더 작은 입력으로 줄여 가는 과정입니다.",
      },
      {
        term: "시드",
        gloss: "무작위 입력의 순서를 정하는 값으로, 같은 시드는 같은 입력을 다시 만듭니다.",
      },
    ],
    chapters: [
      {
        keyword: "예시 테스트",
        title: "손으로 고른 입력으로 확인하기",
        scene: "examples",
        body: [
          "테스트의 기본은 **예시 테스트**입니다. 입력 하나를 고르고 기대하는 출력을 적습니다. 이 항목의 기록은 두 함수를 썼습니다. 하나는 run-length 인코딩으로 aaab를 3a1b로 바꾸고 다시 되돌립니다. 다른 하나는 금액을 센트 단위로 n명에게 나눕니다.",
          "두 함수에는 버그를 하나씩 넣었습니다. 디코더는 개수를 한 자리만 읽고, 나누기는 몫을 모두 같은 방향으로 반올림합니다. 빈 문자열부터 z 9개까지, split(100, 4)부터 split(7, 1)까지 예시 테스트 10개는 모두 통과했습니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 글자가 10개면 인코딩은 10a가 되고, 버그가 있는 디코더는 이것을 빈 문자열로 읽습니다. 예시는 고른 입력만 확인합니다. 그렇다면 입력을 고르는 대신 모든 입력에 성립할 규칙을 적으면 어떨까요? 이 규칙이 **속성**입니다.",
        },
      },
      {
        keyword: "속성",
        title: "모든 입력에 성립할 규칙 적기",
        scene: "plain",
        body: [
          "fast-check 문서는 **속성**을 코드의 입력과 출력 사이에 모든 입력에 대해 성립해야 하는 관계라고 정의합니다. Claessen과 Hughes의 QuickCheck(2000)는 속성을 함수로 적으면 무작위 입력 100개로 확인하고, 틀리면 반례를 보여 줍니다. 논문은 100이 꽤 임의의 수라고 각주에 적습니다. 디코더의 속성은 왕복입니다. 어떤 문자열이든 인코딩 후 디코딩하면 원래 문자열이 나와야 합니다.",
          "기록에서 fast-check 4.11.0으로 a, b, c로 된 문자열을 만들어 시드 1부터 100까지, 시드마다 입력 100개를 넣었습니다. 기본 크기에서는 100개 시드 모두 버그를 놓쳤습니다. size를 medium으로 키우자 10개 시드에서 찾았고, 첫 실패까지 입력 수의 중앙값은 61이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "균등하게 고른 글자로는 같은 글자 10개가 드물게만 나옵니다. 그렇다면 버그가 사는 입력이 자주 나오게 입력을 만드는 코드를 직접 짜면 어떨까요? 이 코드가 **생성기**입니다.",
        },
      },
      {
        keyword: "생성기",
        title: "버그가 사는 입력을 만드는 생성기 짜기",
        scene: "runs",
        body: [
          "QuickCheck 논문은 테스트 데이터의 분포가 실제 데이터를 따를 때 무작위 테스트가 가장 효과적이고, 알맞은 **생성기**를 짜면 분포를 조절할 수 있다고 씁니다. fast-check는 생성기를 arbitrary라고 부르고, 작은 것을 조합해 큰 것을 만듭니다.",
          "기록의 생성기는 같은 글자 1~20개의 묶음을 여러 개 이어 문자열을 만듭니다. 이 생성기는 100개 시드 모두에서 버그를 찾았고, 첫 실패까지 입력 수는 중앙값 1, 최대 4였습니다. Go의 testing/quick에서도 같았습니다. 균등한 글자 생성기는 100개 시드 중 9개, 묶음 생성기는 100개 모두에서 찾았습니다.",
        ],
        note: {
          kind: "cost",
          text: "생성기는 입력의 모양을 아는 사람이 짜는 코드입니다. 찾은 반례도 문제입니다. 첫 실패 입력은 중앙값 47자였고, 어느 부분이 원인인지 바로 보이지 않습니다. 실패를 유지하면서 입력을 줄여 가면 어떨까요? 이것이 **축소**입니다.",
        },
      },
      {
        keyword: "축소",
        title: "반례를 가장 작게 줄이기",
        scene: "shrink",
        body: [
          "fast-check는 실패한 테스트를 찾으면 반례를 주고, 그 반례를 가능한 작게 만들려고 합니다. 이것이 **축소**입니다. 기록에서 시드 1의 첫 실패 입력은 91자였고, 6번 축소한 뒤 aaaaaaaaaa(10자)를 보고했습니다. 100개 시드 중 99개가 aaaaaaaaaa, 1개가 bbbbbbbbbb로 끝났습니다. 줄어든 반례는 버그를 바로 가리킵니다. 버그가 있는 디코더에 10a를 주면 빈 문자열이 나옵니다.",
          "Go의 testing/quick은 축소하지 않습니다. rapid 문서는 testing/quick에 편리한 데이터 생성과 어떤 형태의 최소화도 없다고 적습니다. 기록에서 testing/quick이 보고한 실패 입력은 중앙값 262자였고, rapid v1.3.0은 20개 시드 모두 aaaaaaaaaa로 줄였습니다.",
          "축소는 탐색이라 가장 작은 반례를 보장하지 않습니다. 나누기 버그는 100개 시드 모두에서 찾았고, 81개 시드가 1센트를 둘로 나누는 [1, 2]까지 줄였습니다. 시드 1은 [7411368, 5]에서 22번 축소한 뒤 [2731, 2]에서 멈췄습니다.",
        ],
        note: {
          kind: "limit",
          text: "어떤 반례가 나오는지, 반례가 나오기는 하는지가 실행마다 달라집니다. 실패를 다시 만들려면 무엇을 남겨야 할까요? 답은 **시드**입니다.",
        },
      },
      {
        keyword: "시드",
        title: "시드를 고정하고 반례를 예시로 남기기",
        scene: "seed",
        body: [
          "무작위 입력은 **시드**에서 나옵니다. 기록에서 시드를 고정하지 않고 5번 돌리자 시드가 5개 모두 달랐습니다. size medium 생성기는 100개 시드 중 10개에서만 실패했으므로, 시드를 정하지 않은 같은 테스트는 어떤 실행에서 실패하고 어떤 실행에서 통과합니다.",
          "fast-check는 실패마다 seed와 path를 보고하고, 이 값을 넣으면 중간 입력을 거치지 않고 보고된 실패에서 바로 시작합니다. 기록에서 seed=1, path=0:1:0:1:2:2:5로 다시 돌리자 1번째 입력에서 aaaaaaaaaa로 실패했습니다. Hypothesis는 실패를 자동으로 저장해 다음 실행에서 먼저 다시 시도합니다. 실패를 재현하는 @reproduce_failure의 blob은 버전 사이에 안정적이지 않아 테스트에 영구히 두지 말라고 합니다.",
          "이 항목의 예제는 이렇게 씁니다. Go 테스트는 시드 1로 돌고 시드를 로그에 남기며, 야간 워크플로는 실행마다 새 시드로 입력 10,000개를 확인합니다. 찾은 반례 aaaaaaaaaa와 [1, 2]는 예시 테스트로 고정했습니다. 비용은 실행 시간과 생성기 코드입니다. 기록에서 입력 100개 한 번은 왕복 0.345ms, 예시 10개는 0.005ms였고, 기기 한 대의 로컬 실행입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Example test",
        gloss: "A test that checks one input the developer picked against its expected output.",
      },
      {
        term: "Property",
        gloss: "A relationship between input and output that should hold for every input.",
      },
      {
        term: "Generator",
        gloss: "Code that makes random inputs for a property; fast-check calls it an arbitrary.",
      },
      {
        term: "Shrinking",
        gloss: "Cutting a failing input down to smaller inputs for as long as the failure holds.",
      },
      {
        term: "Seed",
        gloss:
          "The value that fixes the sequence of random inputs; the same seed makes the same inputs again.",
      },
    ],
    chapters: [
      {
        keyword: "Example test",
        title: "Check inputs picked by hand",
        scene: "examples",
        body: [
          "The basic test is an **example test**: pick one input and write down the expected output. This entry's recorded runs use two functions. One is run-length encoding, turning aaab into 3a1b and back. The other splits an amount in cents among n people.",
          "Each function got one bug. The decoder reads only one digit per count, and the split rounds every share the same way. All 10 example tests passed, from the empty string to nine z's and from split(100, 4) to split(7, 1).",
        ],
        note: {
          kind: "limit",
          text: "Ten of one letter encode to 10a, and the buggy decoder reads that as an empty string. Examples check only the inputs you picked. So what if, instead of picking inputs, you wrote a rule that holds for every input? That rule is a **property**.",
        },
      },
      {
        keyword: "Property",
        title: "Write a rule that holds for every input",
        scene: "plain",
        body: [
          "The fast-check docs define a **property** as an assertion of a relationship between a code's input and output which should hold for all sets of inputs. Claessen and Hughes's QuickCheck (2000) checks a property written as a function on 100 random inputs and shows a counterexample when it fails; a footnote calls 100 a rather arbitrary number. The decoder's property is a roundtrip: any string, encoded and then decoded, must come back unchanged.",
          "In the recorded runs, fast-check 4.11.0 generated strings of a, b and c for seeds 1 to 100, 100 inputs per seed. With the default size, all 100 seeds missed the bug. With size medium, 10 seeds found it, with a median of 61 inputs to the first failure.",
        ],
        note: {
          kind: "limit",
          text: "Letters picked uniformly rarely line up ten of a kind. So what if you wrote the code that makes inputs yourself, so the inputs where the bug lives come up often? That code is a **generator**.",
        },
      },
      {
        keyword: "Generator",
        title: "Write a generator that makes the inputs the bug lives in",
        scene: "runs",
        body: [
          "The QuickCheck paper says random testing is most effective when the distribution of test data follows that of actual data, and that a suitable **generator** lets the tester control the distribution. fast-check calls generators arbitraries, and combines small ones into larger ones.",
          "The generator in the recorded runs joins runs of one letter, 1 to 20 long. It found the bug on all 100 seeds, with a median of 1 and at most 4 inputs to the first failure. Go's testing/quick showed the same: a uniform-letter generator found it on 9 of 100 seeds and the runs generator on all 100.",
        ],
        note: {
          kind: "cost",
          text: "A generator is code written by someone who knows the shape of the input. The counterexample is a problem too: the first failing input had a median of 47 characters, and which part causes the failure isn't obvious. What if the input were cut down while it still fails? That is **shrinking**.",
        },
      },
      {
        keyword: "Shrinking",
        title: "Cut the counterexample down to the smallest",
        scene: "shrink",
        body: [
          "When fast-check detects a failed test it provides a counterexample and attempts to make it as small as possible. That is **shrinking**. In the recorded runs, seed 1's first failing input was 91 characters, and after 6 shrinks fast-check reported aaaaaaaaaa (10 characters). 99 of 100 seeds ended on aaaaaaaaaa and 1 on bbbbbbbbbb. The shrunk counterexample points straight at the bug: given 10a, the buggy decoder returns an empty string.",
          "Go's testing/quick does not shrink. The rapid docs say testing/quick lacks both convenient data generation and any form of test case minimization. In the recorded runs, testing/quick's failing inputs had a median of 262 characters, and rapid v1.3.0 shrank all 20 seeds to aaaaaaaaaa.",
          "Shrinking is a search, so it doesn't guarantee the smallest counterexample. The split bug was found on all 100 seeds, and 81 seeds shrank it to [1, 2], one cent split in two. Seed 1 went from [7411368, 5] and stopped at [2731, 2] after 22 shrinks.",
        ],
        note: {
          kind: "limit",
          text: "Which counterexample comes out, and whether one comes out at all, changes from run to run. What has to be kept to make a failure happen again? The answer is the **seed**.",
        },
      },
      {
        keyword: "Seed",
        title: "Pin the seed and keep the counterexample as an example",
        scene: "seed",
        body: [
          "Random inputs come from a **seed**. In the recorded runs, 5 runs without a pinned seed used 5 different seeds. The size medium generator failed on only 10 of 100 seeds, so the same test with no seed set fails on some runs and passes on others.",
          "fast-check reports a seed and a path with each failure, and passing them back starts directly from the reported failure without the intermediate inputs. In the recorded runs, rerunning with seed=1 and path=0:1:0:1:2:2:5 failed on the first input with aaaaaaaaaa. Hypothesis saves failures automatically and retries them first on the next run. The blob in @reproduce_failure, which replays a failure, is not stable across versions, so it should not stay on tests permanently.",
          "This entry's examples do it this way. The Go tests run on seed 1 and log the seed, and a nightly workflow checks 10,000 inputs on a new seed each run. The counterexamples found, aaaaaaaaaa and [1, 2], are pinned as example tests. The cost is run time and generator code. In the recorded runs, one run of 100 inputs took 0.345 ms for the roundtrip and the 10 examples 0.005 ms, on one machine locally.",
        ],
      },
    ],
  },
};
