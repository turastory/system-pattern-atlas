import type { SceneId } from "@/entities/pattern/catalog/code-review/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/code-review.tsv
// 기록한 실행: research/verify/code-review/run.sh (results.tsv, recordedRuns.ts). lab은 만든 예입니다.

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
        term: "코드 리뷰",
        gloss: "작성자가 아닌 사람이 변경을 합치기 전에 읽고 검토하는 실천입니다.",
      },
      {
        term: "변경 크기",
        gloss: "한 변경이 더하고 지운 줄 수와 건드린 파일 수입니다.",
      },
      {
        term: "작은 변경",
        gloss: "한 가지만 다루는 스스로 완결된 변경입니다. 보통 기능 하나의 한 부분입니다.",
      },
      {
        term: "코드 소유자",
        gloss:
          "CODEOWNERS 파일에 경로별로 적은 사람이나 팀입니다. 그 경로를 바꾸는 PR에 리뷰어로 자동 요청됩니다.",
      },
      {
        term: "규칙 세트",
        gloss:
          "GitHub에서 브랜치에 병합 조건(승인 수, 코드 소유자 승인, 필수 검사)을 거는 설정입니다.",
      },
      {
        term: "지속적 통합",
        gloss: "변경을 자주 합치고 그때마다 자동 빌드와 테스트로 확인하는 실천입니다.",
        slug: "continuous-integration",
      },
    ],
    chapters: [
      {
        keyword: "코드 리뷰",
        title: "합치기 전에 다른 사람이 읽기",
        scene: "review",
        body: [
          "**코드 리뷰**는 작성자가 아닌 사람이 변경을 합치기 전에 읽고 검토하는 실천입니다. Google의 코드 리뷰 가이드는 그 주된 목적을 코드베이스 전체의 건강이 시간이 지나며 나아지게 하는 것으로 둡니다. Software Engineering at Google 9장에 따르면 Google에서는 사실상 모든 변경이 커밋 전에 리뷰를 받고, 다른 엔지니어의 LGTM, 디렉터리 소유자의 승인, 언어 readability 승인이 필요합니다.",
          "Bacchelli와 Bird는 Microsoft에서 개발자 17명을 관찰하고 관리자 165명과 개발자 873명에게 설문하고, 리뷰 코멘트 570개를 분류했습니다. 결함 찾기가 리뷰의 가장 큰 동기였지만 결함 코멘트는 78개(14%)였고, 가장 많은 것은 코드 개선 165개(29%)였습니다. 리뷰는 지식 전달, 팀 인식, 다른 해법 같은 이득을 주었고, 변경을 이해하는 일이 리뷰의 핵심이었다고 보고합니다.",
        ],
        note: {
          kind: "limit",
          text: "리뷰어가 변경을 이해해야 리뷰가 됩니다. 기능 하나를 통째로 한 PR에 올리면 어떻게 될까요? 먼저 **변경 크기**를 재 봅니다.",
        },
      },
      {
        keyword: "변경 크기",
        title: "기능 하나를 한 번에 올리기",
        scene: "big",
        body: [
          "이 항목의 실행은 설명을 위해 만든 예입니다. Go로 된 쇼핑 저장소에 환불 기능을 더하는 변경은 마이그레이션, 환불 로직과 테스트, API와 테스트, 화면, 문서로 이뤄집니다. 이를 PR 하나로 보내면 git diff --numstat 기준 파일 9개, 230줄 추가와 1줄 삭제였고, hmarr/codeowners가 저장소의 CODEOWNERS로 찾은 소유 팀은 다섯이었습니다.",
          "Google의 가이드는 **변경 크기**에 대해 보통 100줄은 적당하고 1000줄은 너무 크다고 쓰고, 최종 판단은 리뷰어가 한다고 덧붙입니다. 여러 파일에 퍼진 변경도 크기를 키운다고 봅니다. 이 실행의 PR은 줄 수로는 1000줄에 한참 못 미치지만, 다섯 팀이 모두 같은 PR을 열어 자기 부분을 찾아야 했습니다.",
        ],
        note: {
          kind: "limit",
          text: "다섯 팀이 한 PR을 함께 붙잡습니다. 같은 변경을 **작은 변경** 여럿으로 나누면 무엇이 달라질까요?",
        },
      },
      {
        keyword: "작은 변경",
        title: "스스로 완결된 작은 변경으로 나누기",
        scene: "small",
        body: [
          "Google의 가이드는 **작은 변경**을 한 가지만 다루는 스스로 완결된 변경으로 정의합니다. 작은 변경은 더 빨리, 더 꼼꼼히 리뷰되고, 버그를 덜 만들고, 거절돼도 버리는 일이 적고, 되돌리기 쉽다고 씁니다. 작은 변경 하나를 리뷰에 보내고 바로 그 위에서 다음 변경을 쓰면 리뷰를 기다리며 멈추지 않는다고 권합니다.",
          "같은 다섯 단계를 쌓아 올린 PR 다섯으로 보내자 PR마다 10, 90, 81, 34, 16줄이었고, 각 PR의 소유 팀은 하나였습니다. 모든 PR의 head에서 go vet과 go test가 통과했고, 마지막 PR의 트리는 큰 PR의 트리와 같았습니다. Software Engineering at Google은 Google에서 변경의 약 35%가 파일 하나를 고친다고 적습니다.",
        ],
        note: {
          kind: "cost",
          text: "리뷰가 다섯 번 필요하고, 뒤의 PR은 앞의 PR을 기다립니다. Google의 가이드는 리뷰 요청에 답하는 데 길어도 한 영업일을 넘기지 말라고 하고, 리뷰가 느리면 팀 전체의 속도가 떨어진다고 씁니다. 그렇다면 PR마다 누가 리뷰할지는 어떻게 정할까요? GitHub는 **코드 소유자**로 정합니다.",
        },
      },
      {
        keyword: "코드 소유자",
        title: "파일마다 리뷰어 정하기",
        scene: "owners",
        body: [
          "GitHub의 CODEOWNERS 파일은 .github/, 저장소 루트, docs/ 가운데 처음 찾은 곳의 파일을 씁니다. 줄마다 경로 패턴과 **코드 소유자**를 적고, PR이 그 경로를 바꾸면 소유자가 리뷰어로 자동 요청됩니다. 여러 줄이 맞으면 마지막으로 맞는 줄이 우선하고, 문법이 틀린 줄은 건너뜁니다. Software Engineering at Google도 디렉터리 소유자의 승인을 리뷰의 한 조건으로 둡니다.",
          "이 항목의 설정 예시는 기본 소유자 * @shop/leads 아래에 디렉터리마다 팀을 둔 CODEOWNERS입니다. 기록한 실행에서 hmarr/codeowners 1.2.1은 PR 여섯의 파일 모두에 소유 팀을 찾았고, 소유자 없는 파일은 0개였습니다. 예시의 TypeScript 코드가 계산한 소유자도 모든 파일에서 같았습니다. @ 없이 shop-web이라고 쓴 줄을 더하자 이 파서는 invalid owner format으로 거부했습니다.",
        ],
        note: {
          kind: "limit",
          text: "리뷰를 요청한다고 승인을 받아야 하는 것은 아닙니다. 승인 없이 합치는 일은 무엇이 막을까요? GitHub는 **규칙 세트**로 막습니다.",
        },
      },
      {
        keyword: "규칙 세트",
        title: "승인 없이는 합치지 못하게 하기",
        scene: "gate",
        body: [
          "GitHub **규칙 세트**(ruleset)의 PR 필수 규칙은 대상 브랜치의 모든 변경이 PR을 거치게 하고, 정한 수의 승인을 요구할 수 있습니다. 코드 소유자가 있는 파일은 그 소유자가 승인해야 하게 할 수 있고, diff를 바꾸는 커밋이 올라오면 이전 승인을 해제하게 할 수 있습니다. 마지막으로 push한 사람이 아닌 사람의 승인을 요구하는 옵션도 있습니다.",
          '이 항목의 ruleset.json은 승인 1개, 코드 소유자 승인, 새 push 때 승인 해제, 필수 검사 test를 겁니다. 기록한 실행에서 GitHub가 공개한 OpenAPI 설명(rest-api-description의 한 커밋)에 있는 저장소 규칙 세트 생성 요청 스키마로 Ajv 8.17.1이 검사해 오류가 없었습니다. required_approving_review_count를 잘못 쓴 키와 문자열 "1"은 거부됐습니다.',
          "장면은 GitHub 문서의 규칙을 옮긴 모델입니다. 이 시뮬레이션에서 billing PR은 승인이 없거나 @shop/web만 승인하면 막히고, @shop/payments가 승인하면 합칠 수 있고, 그 뒤 새 push가 올라오면 다시 막힙니다.",
        ],
        note: {
          kind: "limit",
          text: "리뷰어가 서식이나 테스트 통과를 확인하는 데 시간을 쓰면 설계와 의도를 볼 시간이 줄어듭니다. 기계가 확인할 일은 어떻게 나눌까요?",
        },
      },
      {
        keyword: "지속적 통합",
        title: "기계가 볼 것은 기계에 맡기기",
        scene: "checks",
        body: [
          "Software Engineering at Google은 린터, 포매터, 테스트 같은 도구가 확인을 대부분 자동으로 맡아 리뷰어가 서식보다 중요한 문제에 집중하게 한다고 씁니다. 동시에 도구가 사람의 코드 읽기를 완전히 대신하지는 못할 수도 있다고 적고, 동작을 바꾸는 변경에는 그 동작의 테스트 수정이 함께 들어가야 한다고 봅니다.",
          "GitHub 규칙 세트의 필수 상태 검사는 지정한 CI 검사가 통과해야 병합되게 합니다. **지속적 통합**이 빌드와 테스트를 맡으면 리뷰어는 설계와 의도를 봅니다. 기록한 실행에서 PR 여섯 모두의 head에서 go vet과 go test가 통과했고, ruleset.json은 test 검사를 필수로 둡니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Code review",
        gloss: "Someone other than the author reads and checks a change before it is merged.",
      },
      {
        term: "Change size",
        gloss: "How many lines a change adds and removes, and how many files it touches.",
      },
      {
        term: "Small change",
        gloss:
          "One self-contained change that addresses just one thing, usually one part of a feature.",
      },
      {
        term: "Code owner",
        gloss:
          "A person or team listed for a path in a CODEOWNERS file, automatically requested for review when a pull request changes that path.",
      },
      {
        term: "Ruleset",
        gloss:
          "A GitHub setting that puts merge conditions on a branch: required approvals, code owner review, required checks.",
      },
      {
        term: "Continuous integration",
        gloss: "Merging changes often and checking each with an automated build and tests.",
        slug: "continuous-integration",
      },
    ],
    chapters: [
      {
        keyword: "Code review",
        title: "Have someone else read it before it merges",
        scene: "review",
        body: [
          "In **code review**, someone other than the author reads and checks a change before it is merged. Google's code review guide gives its primary purpose as making sure the overall code health of the code base improves over time. According to chapter 9 of Software Engineering at Google, essentially every change at Google is reviewed before being committed, and it needs an LGTM from another engineer, approval from an owner of the directory, and approval from someone with language readability.",
          "Bacchelli and Bird observed 17 developers at Microsoft, surveyed 165 managers and 873 programmers, and classified 570 review comments. Finding defects was the top motivation for review, yet defect comments numbered 78 (14%), while the most frequent category was code improvements with 165 (29%). They report benefits such as knowledge transfer, team awareness and alternative solutions, and that understanding the change is the key aspect of reviewing.",
        ],
        note: {
          kind: "limit",
          text: "A review only works if the reviewer understands the change. What happens when a whole feature goes up in one pull request? First, measure the **change size**.",
        },
      },
      {
        keyword: "Change size",
        title: "Send a whole feature at once",
        scene: "big",
        body: [
          "This entry's runs use a constructed example. Adding refunds to a Go shop repository takes a migration, the refund logic and its tests, the API and its tests, a UI component and docs. Sent as one pull request, git diff --numstat counted 9 files, 230 lines added and 1 removed, and hmarr/codeowners found five owner teams through the repository's CODEOWNERS.",
          "On **change size**, Google's guide says 100 lines is usually a reasonable size and 1000 lines is usually too large, with the reviewer making the final call. It also counts a change spread across many files as larger. This run's pull request is far below 1000 lines, but all five teams had to open the same pull request and find their part.",
        ],
        note: {
          kind: "limit",
          text: "Five teams share one pull request. What changes when the same work is split into several **small changes**?",
        },
      },
      {
        keyword: "Small change",
        title: "Split it into self-contained small changes",
        scene: "small",
        body: [
          "Google's guide defines a **small change** as one self-contained change that addresses just one thing. Small changes are reviewed more quickly and more thoroughly, are less likely to introduce bugs, waste less work when rejected and are simpler to roll back. It suggests writing one small change, sending it for review and immediately writing the next one on top of it, so you aren't blocked waiting for review.",
          "Sent as five stacked pull requests built from the same five steps, the pull requests were 10, 90, 81, 34 and 16 lines, each with one owner team. go vet and go test passed at the head of every pull request, and the last one's tree was identical to the big pull request's. Software Engineering at Google notes that about 35% of the changes at Google are to a single file.",
        ],
        note: {
          kind: "cost",
          text: "That is five reviews, and each later pull request waits for the one below it. Google's guide sets one business day as the maximum time to respond to a review request, and warns that slow reviews decrease the velocity of the team as a whole. So how is the reviewer for each pull request chosen? GitHub uses **code owners**.",
        },
      },
      {
        keyword: "Code owner",
        title: "Assign reviewers by file",
        scene: "owners",
        body: [
          "GitHub reads the CODEOWNERS file from the first of .github/, the repository root and docs/ where it finds one. Each line is a path pattern followed by **code owners**, who are automatically requested for review when a pull request modifies those paths. When several lines match, the last matching pattern takes the most precedence, and a line with invalid syntax is skipped. Software Engineering at Google likewise makes approval from a directory owner one of the conditions of review.",
          "This entry's config example is a CODEOWNERS file with a default owner, * @shop/leads, and one team per directory below it. In the recorded run, hmarr/codeowners 1.2.1 found an owner team for every file of all six pull requests, with 0 unowned files. The owners computed by the example's TypeScript code matched on every file. With a line that names shop-web without @ appended, the parser refused it with invalid owner format.",
        ],
        note: {
          kind: "limit",
          text: "Requesting a review does not require an approval. What stops a merge without one? On GitHub, a **ruleset**.",
        },
      },
      {
        keyword: "Ruleset",
        title: "Block merges that lack approval",
        scene: "gate",
        body: [
          "The pull request rule of a GitHub **ruleset** requires that all changes to the target branch go through a pull request, and can require a number of approving reviews. It can require that content with a code owner is approved by that code owner, and dismiss stale approvals when commits that affect the diff are pushed. Another option requires approval from someone other than the last person to push.",
          "This entry's ruleset.json sets 1 approval, code owner review, dismissal of stale approvals on push, and a required check named test. In the recorded run, Ajv 8.17.1 validated it against the request body schema for creating a repository ruleset in GitHub's published OpenAPI description, pinned to one commit of rest-api-description, with no errors. A misspelled required_approving_review_count and the string \"1\" were both rejected.",
          "The scene is a model of the rules as GitHub documents them. In this simulation the billing pull request is blocked with no approval or with only @shop/web's, can merge once @shop/payments approves, and is blocked again by a new push.",
        ],
        note: {
          kind: "limit",
          text: "Time a reviewer spends checking formatting or whether tests pass is time not spent on design and intent. How do you hand the mechanical checks to machines?",
        },
      },
      {
        keyword: "Continuous integration",
        title: "Leave to machines what machines can check",
        scene: "checks",
        body: [
          "Software Engineering at Google writes that tooling such as linters, formatters and tests provides most of that checking automatically, letting reviewers focus on more important concerns than formatting. It adds that tooling might never completely obviate the value of human inspection of code, and that a change that modifies behavior should include revisions to the tests for that behavior.",
          "Required status checks in a GitHub ruleset ensure the required CI tests pass before a merge. When **continuous integration** takes the build and tests, reviewers look at design and intent. In the recorded run, go vet and go test passed at the head of all six pull requests, and ruleset.json makes the test check required.",
        ],
      },
    ],
  },
};
