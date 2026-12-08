import type { SceneId } from "@/entities/pattern/catalog/gitflow/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/gitflow.tsv
// 기록한 실행: research/verify/gitflow/run.sh (results.tsv, recordedRuns.ts).
// 체크아웃 패키지와 그 작업은 이 항목을 위해 만든 예이고, 실행은 한 머신의 로컬 실행입니다.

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
        term: "develop 브랜치",
        gloss:
          "다음 릴리스를 위해 전달된 최신 개발 변경을 담는 브랜치로, main과 함께 끝없이 삽니다.",
      },
      {
        term: "릴리스 브랜치",
        gloss:
          "develop에서 갈라져 버전을 올리고 버그 수정과 릴리스 준비만 받은 뒤 main과 develop에 합치는 브랜치입니다.",
      },
      {
        term: "핫픽스 브랜치",
        gloss:
          "운영 중인 버전의 급한 버그를 고치려고 main에서 갈라져 main과 develop에 합치는 브랜치입니다.",
      },
      {
        term: "회귀",
        gloss: "한 번 고친 버그가 이후 버전에서 다시 나타나는 일입니다.",
      },
      {
        term: "트렁크 기반 개발",
        gloss: "짧은 브랜치를 자주 트렁크에 합치고, 트렁크에서 릴리스하는 브랜치 모델입니다.",
        slug: "trunk-based-development",
      },
    ],
    chapters: [
      {
        keyword: "develop 브랜치",
        title: "main과 develop 두 줄로 나누기",
        scene: "model",
        body: [
          "Vincent Driessen은 2010년 1월 글에서 수명이 끝없는 두 브랜치를 둡니다. main(글에서는 master)의 HEAD는 언제나 운영에 나갈 수 있는 상태이고, **develop 브랜치**의 HEAD는 다음 릴리스를 위해 전달된 최신 개발 변경을 담습니다. 이를 통합 브랜치라고 부르는 사람도 있다고 씁니다. 기능 브랜치는 develop에서 갈라져 develop으로 돌아갑니다. 병합에는 --no-ff를 써서 늘 새 병합 커밋을 만들고, 기능 브랜치가 있었다는 기록을 남깁니다. main에 무언가 합쳐지면 정의상 새 운영 릴리스입니다.",
          "이 항목의 기록은 설명을 위해 만든 예입니다. 작은 Go 체크아웃 패키지에 기능 셋(주문 라우트, 쿠폰, 익스프레스 배송)과 버그 수정 하나를 1.0.0, 1.0.1, 1.1.0으로 내보냈습니다. 이 항목의 gitflow.ts가 만든 git 명령을 임시 저장소에서 그대로 실행했습니다. 1.0.0에는 정확히 50,000인 장바구니에 배송비 3,000이 붙는 버그가 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "develop에 쌓인 기능은 언제, 어떻게 main으로 갈까요? 그 길목이 **릴리스 브랜치**입니다.",
        },
      },
      {
        keyword: "릴리스 브랜치",
        title: "릴리스 브랜치에서 버전 다듬기",
        scene: "release",
        body: [
          "**릴리스 브랜치**는 develop에서 갈라져 버전 번호를 올립니다. 그동안 이 브랜치에는 작은 버그 수정과 릴리스 메타데이터 준비가 들어가고, 큰 새 기능은 엄격히 금지됩니다. 끝낼 때는 main에 합치고, main의 그 커밋에 태그를 달고, develop에도 다시 합칩니다.",
          "기록에서 릴리스 하나를 시작하고 끝내는 데 git 명령 8개가 들었습니다. 브랜치 생성, 버전 커밋, 전환 2번, 병합 2번, 태그, 브랜치 삭제입니다. 처음부터 1.1.0까지 git-flow 명령은 모두 37개였고, 그중 병합이 9번이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "운영 중인 1.0.0의 배송비 버그는 develop에 쌓인 기능을 기다리지 않고 고쳐야 합니다. git-flow는 이를 위해 main에서 바로 갈라지는 **핫픽스 브랜치**를 둡니다.",
        },
      },
      {
        keyword: "핫픽스 브랜치",
        title: "핫픽스를 main과 develop 두 곳에 합치기",
        scene: "hotfix",
        body: [
          "**핫픽스 브랜치**는 main에서 갈라져 main과 develop 두 곳에 합칩니다. Driessen은 develop에도 합치는 이유를 다음 릴리스에도 그 수정이 들어가게 하기 위해서라고 씁니다. 릴리스 브랜치가 열려 있으면 develop 대신 그 브랜치에 합치라고 합니다.",
          "기록에서 hotfix-1.0.1은 조건의 >를 >=로 바꾸고 테스트를 더했습니다. main에는 충돌 없이 합쳐져 1.0.1 태그가 붙었습니다. develop에 합칠 때는 익스프레스 기능이 quote.go의 같은 줄을 이미 바꿔 두어 1줄 대 1줄이 충돌했습니다. develop 쪽 줄에 수정을 손으로 다시 적용해 풀었고, 1.1.0의 50,000 장바구니는 배송비가 0이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "두 번째 병합은 사람이 기억해서 해야 하는 일입니다. 잊으면 무엇이 일어날까요?",
        },
      },
      {
        keyword: "회귀",
        title: "develop 병합을 잊으면 돌아오는 버그",
        scene: "forgot",
        body: [
          "같은 기록을 핫픽스를 main에만 합치고 다시 재생했습니다. 1.0.1의 배송비는 0이었습니다. release-1.1.0은 수정이 없는 develop에서 갈라졌고, 그 브랜치의 테스트 6개는 모두 통과했습니다. 수정과 함께 들어간 테스트가 그 브랜치에는 없었습니다.",
          "release-1.1.0을 main에 합치자 VERSION과 quote.go가 충돌했습니다. 이 기록은 충돌을 모두 릴리스 브랜치 쪽으로 풀도록 만든 조건입니다(git merge -X theirs). 사람이 quote.go의 두 줄을 비교해 손으로 풀었다면 수정이 남았을 수도 있습니다. 이 조건에서 1.1.0의 50,000 장바구니에는 다시 배송비 3,000이 붙었습니다. 1.1.0 태그에서 go test를 돌리자 TestFreeShippingAtTheLine이 실패했습니다. Martin Fowler는 릴리스 브랜치의 수정을 메인라인에 옮기는 일은 잊기 쉽고, 그 결과인 **회귀**는 매우 민망하다고 씁니다.",
          "이 항목의 release-guard.yml은 develop이나 릴리스 브랜치에 푸시될 때, 릴리스 태그의 커밋 가운데 그 브랜치에 없는 것을 찾습니다. 그 검사 단계를 로컬에서 release-1.1.0에 돌리자 1.0.1의 커밋 2개가 없다며 실패했고, 핫픽스를 develop에 합친 기록에서는 통과했습니다. 이 검사는 main 병합의 충돌을 어떻게 풀었는지와 상관없이, 핫픽스 커밋이 그 브랜치에 없으면 실패합니다.",
        ],
        note: {
          kind: "limit",
          text: "기억에 기대는 두 번째 병합을 아예 없앨 수는 없을까요? 수정이 늘 트렁크에 먼저 들어가면 다음 릴리스는 수정을 저절로 갖습니다.",
        },
      },
      {
        keyword: "트렁크 기반 개발",
        title: "트렁크에서 고치고 cherry-pick하기",
        scene: "trunk",
        body: [
          "세 번째 재생은 **트렁크 기반 개발**입니다. 짧은 브랜치를 main에 바로 합쳤고, 릴리스는 main의 태그였습니다. 수정은 main에 먼저 합친 뒤, 1.0.0 태그에서 만든 릴리스 브랜치로 cherry-pick해 1.0.1을 붙였습니다. trunkbaseddevelopment.com은 릴리스 브랜치에는 트렁크에서 cherry-pick만 하고, 릴리스 브랜치를 트렁크에 다시 합치지 않는다고 씁니다.",
          "cherry-pick도 같은 줄에서 1줄 대 1줄이 충돌했습니다. 충돌은 사라지지 않고 자리를 옮겼습니다. 대신 1.1.0은 main의 태그라 수정이 처음부터 들어 있었습니다. git 명령은 git-flow 37개, 잊은 경우 35개, 트렁크 34개로 비슷했고, 트렁크 쪽은 버전 커밋 대신 cherry-pick이 하나 있었습니다.",
          "Driessen은 2020년 글 머리에 덧붙인 반성에서, 웹 앱처럼 [지속적으로 전달](continuous-delivery)하는 소프트웨어라면 GitHub flow 같은 훨씬 단순한 흐름을 권합니다. 명시적으로 버전을 매기거나 여러 버전을 함께 지원해야 한다면 git-flow가 여전히 맞을 수 있다고 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "develop branch",
        gloss:
          "The branch whose HEAD holds the latest delivered development changes for the next release; it lives as long as main.",
      },
      {
        term: "Release branch",
        gloss:
          "A branch off develop that bumps the version and takes only bug fixes and release preparation, then merges into main and back into develop.",
      },
      {
        term: "Hotfix branch",
        gloss:
          "A branch off main to fix an urgent defect in a production version, merged into main and develop.",
      },
      {
        term: "Regression",
        gloss: "A fixed bug coming back in a later version.",
      },
      {
        term: "Trunk-Based Development",
        gloss:
          "A branching model where short branches merge into trunk often and releases come from trunk.",
        slug: "trunk-based-development",
      },
    ],
    chapters: [
      {
        keyword: "develop branch",
        title: "Split the work into main and develop",
        scene: "model",
        body: [
          "In a January 2010 post, Vincent Driessen keeps two branches with an infinite lifetime. HEAD of main (master in the post) always reflects a production-ready state, and HEAD of the **develop branch** reflects the latest delivered development changes for the next release; some would call it the integration branch. Feature branches branch off develop and merge back into it. Merges use --no-ff, which always creates a new commit object and keeps the record that a feature branch existed. Each time changes are merged back into main, this is a new production release by definition.",
          "The record in this entry is a constructed example. Three features (an orders route, coupons, express shipping) and one bug fix to a small Go checkout package were released as 1.0.0, 1.0.1 and 1.1.0. The git commands the entry's gitflow.ts produced were run as they are in a temporary repository. 1.0.0 has a bug: a cart of exactly 50,000 pays 3,000 shipping.",
        ],
        note: {
          kind: "limit",
          text: "When and how do the features collected on develop reach main? Through a **release branch**.",
        },
      },
      {
        keyword: "Release branch",
        title: "Prepare the version on a release branch",
        scene: "release",
        body: [
          "A **release branch** branches off develop and bumps the version number. Meanwhile it takes minor bug fixes and release metadata; adding large new features there is strictly prohibited. To finish it, merge it into main, tag that commit on main, and merge it back into develop.",
          "In the record, starting and finishing one release took 8 git commands: create the branch, commit the version, switch twice, merge twice, tag, and delete the branch. From the start to 1.1.0, git-flow took 37 commands, 9 of them merges.",
        ],
        note: {
          kind: "limit",
          text: "The shipping bug in 1.0.0, already in production, has to be fixed without waiting for the features on develop. For that git-flow has a **hotfix branch** straight off main.",
        },
      },
      {
        keyword: "Hotfix branch",
        title: "Merge the hotfix into both main and develop",
        scene: "hotfix",
        body: [
          "A **hotfix branch** branches off main and merges into both main and develop. Driessen merges it into develop too in order to safeguard that the bugfix is included in the next release as well. When a release branch currently exists, the hotfix merges into that release branch instead of develop.",
          "In the record, hotfix-1.0.1 changed > to >= in the condition and added a test. It merged into main cleanly and was tagged 1.0.1. Merging into develop conflicted 1 line against 1, because the express feature had already changed the same line of quote.go. Applying the fix by hand to develop's line resolved it, and in 1.1.0 the 50,000 cart shipped free.",
        ],
        note: {
          kind: "limit",
          text: "The second merge is something a person has to remember. What happens if they forget?",
        },
      },
      {
        keyword: "Regression",
        title: "Forget the develop merge and the bug comes back",
        scene: "forgot",
        body: [
          "The same record was played again with the hotfix merged into main only. 1.0.1 shipped the cart free. release-1.1.0 branched off develop, which had no fix, and all 6 of its tests passed. The test that came with the fix was not on that branch.",
          "Merging release-1.1.0 into main conflicted in VERSION and quote.go. This record is built to resolve every conflict on the release branch's side (git merge -X theirs). A person comparing the two lines of quote.go by hand might have kept the fix. Under this condition the 50,000 cart paid 3,000 shipping again in 1.1.0. go test at tag 1.1.0 failed TestFreeShippingAtTheLine. Martin Fowler writes that it's too easy to neglect to copy release branch fixes over to the mainline, and the resulting **regression** is very embarrassing.",
          "The entry's release-guard.yml runs on pushes to develop or a release branch and looks for commits of release tags missing from that branch. Run locally on release-1.1.0, its check step failed with 2 commits of 1.0.1 missing, and in the record where the hotfix reached develop it passed. The check fails on the missing hotfix commits however the merge into main is resolved.",
        ],
        note: {
          kind: "limit",
          text: "Could the second merge that relies on memory go away? If every fix lands on trunk first, the next release has it on its own.",
        },
      },
      {
        keyword: "Trunk-Based Development",
        title: "Fix on trunk, then cherry-pick",
        scene: "trunk",
        body: [
          "The third play is **Trunk-Based Development**. Short branches merged straight into main, and releases were tags on main. The fix merged into main first, then was cherry-picked onto a release branch made from tag 1.0.0 and tagged 1.0.1. trunkbaseddevelopment.com writes that release branches get cherry-picks from the trunk only, and are not merged back into trunk.",
          "The cherry-pick also conflicted 1 line against 1 on the same line. The conflict did not go away; it moved. In exchange, 1.1.0 was a tag on main and had the fix from the start. The git commands were close: 37 for git-flow, 35 when the merge was forgotten, 34 for trunk, where a cherry-pick took the place of the version commits.",
          "In a note of reflection added to the top of his post in 2020, Driessen suggests a much simpler workflow, like GitHub flow, for software that is [continuously delivered](continuous-delivery), such as web apps. If you are building software that is explicitly versioned, or need to support multiple versions in the wild, he writes that git-flow may still be as good of a fit.",
        ],
      },
    ],
  },
};
