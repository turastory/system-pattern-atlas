import type { SceneId } from "@/entities/pattern/catalog/continuous-integration/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/continuous-integration.tsv
// 기록한 실행: research/verify/continuous-integration/run.sh (results.tsv, recordedRuns.ts).
// 네 개발자의 5일 작업은 이 항목을 위해 만든 예이고, 실행은 한 머신의 로컬 실행입니다.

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
        term: "장수 브랜치",
        gloss: "메인에서 갈라져 며칠이나 몇 주 동안 합치지 않고 따로 쌓아 가는 브랜치입니다.",
      },
      {
        term: "지속적 통합",
        gloss:
          "팀의 모두가 적어도 하루에 한 번 메인에 합치고, 합칠 때마다 자동 빌드와 테스트로 확인하는 개발 방식입니다.",
      },
      {
        term: "의미 충돌",
        gloss: "git은 깔끔하게 합쳤지만 합친 코드가 컴파일되지 않거나 다르게 동작하는 충돌입니다.",
      },
      {
        term: "통합 빌드",
        gloss:
          "메인에 합친 코드를 받아 빌드와 테스트를 돌리고, 초록이어야 통합이 끝났다고 보는 빌드입니다.",
      },
      {
        term: "자체 테스트 빌드",
        gloss: "빌드 안에서 자동 테스트까지 돌려, 코드가 깨지면 빌드가 실패하게 만든 것입니다.",
      },
    ],
    chapters: [
      {
        keyword: "장수 브랜치",
        title: "각자 브랜치에서 일주일 작업하고 한 번에 합치기",
        scene: "weekly",
        body: [
          "이 항목의 기록은 설명을 위해 만든 예입니다. 작은 Go 쇼핑 모듈에서 ana, ben, cho, dan 네 사람이 5일 동안 하루에 변경 하나씩을 씁니다. 라우트 추가, 설정 값 변경, 함수 이름 변경, 새 보고서 함수, 테스트 추가입니다. 같은 변경을 임시 git 저장소에서 두 번 재생했고, 합칠 때마다 이 항목의 ci.yml 단계(go vet, go build, go test)를 돌렸습니다.",
          "첫 번째 재생에서 네 사람은 첫날 메인에서 갈라진 **장수 브랜치**에서 일하고 5일째에 차례로 합쳤습니다. 각자의 브랜치 빌드는 20번 모두 초록이었습니다. Fowler는 기능 브랜치에서 빌드를 돌리는 것을 semi-integration이라 부르고, 그것은 지속적 통합이 아니라고 답합니다. 합치자 4번 중 3번이 충돌했고, 파일 4개에서 28줄이 충돌 표시 안에 들어갔습니다. 마지막에 합친 dan 한 사람의 충돌만 두 파일 15줄이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "Martin Fowler는 몇 주 동안 드러나지 않은 충돌은 풀기 매우 어려울 수 있다고 씁니다. 충돌이 쌓이기 전에 더 자주 합치면 어떨까요? 이것이 **지속적 통합**입니다.",
        },
      },
      {
        keyword: "지속적 통합",
        title: "매일 메인에 합치기",
        scene: "daily",
        body: [
          "Fowler는 **지속적 통합**을 팀의 각 사람이 적어도 하루에 한 번 동료의 변경과 함께 자기 변경을 코드베이스에 합치는 개발 방식으로 정의하고, Kent Beck이 1990년대 익스트림 프로그래밍의 일부로 발전시켰다고 적습니다. 그의 경험칙은 모든 개발자가 매일 메인에 커밋하는 것입니다.",
          "두 번째 재생에서 네 사람은 매일 아침 메인에서 시작해 저녁에 차례로 합쳤습니다. 합친 횟수는 20번으로 늘었고, 충돌은 5번, 파일은 매번 1개, 충돌 줄은 모두 12줄이었습니다. 같은 날 두 사람이 라우트 목록 끝에 한 줄씩 더한 경우가 4번, 설정 상수 두 개를 바로 붙은 줄에서 바꾼 경우가 1번이었습니다. Fowler는 며칠 치 작업보다 몇 시간 치 작업을 합치기가 훨씬 쉽다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "git이 보는 충돌은 같은 줄을 서로 다르게 고친 텍스트 충돌뿐입니다. git이 깔끔하게 합쳤는데 코드가 깨진다면 누가 알려 줄까요?",
        },
      },
      {
        keyword: "의미 충돌",
        title: "깔끔하게 합쳐져도 깨지는 코드",
        scene: "semantic",
        body: [
          "Fowler는 동료가 함수 이름을 바꾸고 내가 새로 쓴 코드에서 그 함수를 부르는 경우를 예로 들고, 정적 타입 언어라면 컴파일 실패로 드러날 수 있다고 씁니다. 이 기록에서 ana는 1일째 price.Total을 price.Sum으로 바꿨고, cho는 1, 2, 4, 5일째 보고서 함수에서 자기 체크아웃에 보이는 이름으로 그 함수를 불렀습니다. ben은 2일째 무료 배송 기준 바로 아래 주문에 배송비가 붙는다는 테스트를 더했고, dan은 3일째 그 기준을 50,000에서 40,000으로 낮췄습니다. 두 경우 모두 git은 충돌 없이 합쳤습니다.",
          "매일 합친 쪽에서 cho의 1일째 병합은 go vet이 undefined: price.Total로 막았고, cho는 호출 1곳을 고쳤습니다. 2일째부터 cho의 체크아웃에는 price.Sum이 있었습니다. dan은 3일째 자기 브랜치 빌드에서 이미 ben의 테스트가 실패했습니다. 일주일 뒤 합친 쪽에서는 두 **의미 충돌**이 모두 5일째에야 드러났고, cho는 나흘에 걸쳐 쓴 호출 4곳을 고쳐야 했습니다.",
        ],
        note: {
          kind: "limit",
          text: "두 충돌을 드러낸 것은 git이 아니라 빌드와 테스트였습니다. 그렇다면 합칠 때마다 같은 빌드를 반드시 돌려야 합니다. 그 빌드가 **통합 빌드**입니다.",
        },
      },
      {
        keyword: "통합 빌드",
        title: "합칠 때마다 같은 빌드를 돌리기",
        scene: "gate",
        body: [
          "Fowler는 메인이 커밋을 받을 때마다 CI 서비스가 메인의 최신 코드를 받아 빌드하고, 이 **통합 빌드**가 초록이어야 통합이 끝난다고 씁니다. Kent Beck의 말을 빌려 빌드를 고치는 일보다 우선인 일은 없다고 하고, 보통은 마지막 커밋을 되돌리는 것이 가장 좋은 방법이라고 합니다. 빌드 시간은 XP의 10분 지침이 대부분의 프로젝트에 충분히 합리적이라고 봅니다.",
          "이 기록은 메인이 움직이기 전에 합친 결과로 빌드를 돌렸습니다. GitHub의 merge queue도 대기열 앞의 변경과 합친 임시 브랜치에서 필수 검사를 돌리고, 실패한 pull request를 대기열에서 뺍니다. 매일 합친 쪽은 통합 빌드 22번 중 2번이 빨강이었고, 두 번 모두 고친 뒤 다시 돈 빌드가 초록이어서 메인은 한 번도 깨지지 않았습니다. Google의 TAP은 하루 50,000개가 넘는 고유 변경을 받으며, 빠른 presubmit을 통과한 변경은 95% 넘게 나머지 테스트도 통과한다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "dan의 변경을 막은 것은 ben이 이틀 전에 쓴 테스트 하나였습니다. 그 테스트가 없었다면 통합 빌드는 무엇을 보았을까요?",
        },
      },
      {
        keyword: "자체 테스트 빌드",
        title: "테스트가 확인하는 만큼만 잡는 빌드",
        scene: "untested",
        body: [
          "ben의 테스트가 없는 처음 상태에 dan의 3일째 변경만 올려 같은 빌드를 돌렸습니다. go vet, go build, go test 세 단계가 모두 초록이었습니다. 코드대로라면 49,000짜리 주문의 배송비가 사라지지만(실행으로 잰 값은 아닙니다) 그 경계를 확인하는 테스트가 없었습니다. Fowler는 자체 테스트 코드를 지속적 통합의 필수 전제로 꼽고, 건전한 테스트 묶음이라면 어떤 손상도 테스트를 빨갛게 만든다고 씁니다. [테스트 주도 개발](test-driven-development)은 그런 테스트를 얻는 방법 중 하나입니다.",
          "Fowler는 지속적 통합이 맞지 않는 곳으로 관리자도 일주일에 몇 시간만 쓰는 전형적인 오픈소스처럼 제품에 전업으로 매달리지 않는 팀과, 필요한 실천을 따를 기술이 없는 팀을 듭니다. 합치기 전에 리뷰를 기다리는 pull request는 몇 시간이나 며칠이 걸려 통합의 박자를 깨뜨릴 수 있다고도 씁니다. 끝나지 않은 기능은 [피처 플래그](feature-flag)나 branch by abstraction으로 숨긴 채 매일 합칩니다. 매일 합친 메인은 언제든 내보낼 수 있는 [지속적 전달](continuous-delivery)의 출발점입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Long-lived branch",
        gloss:
          "A branch that splits from the mainline and builds up work for days or weeks before it merges.",
      },
      {
        term: "Continuous Integration",
        gloss:
          "Everyone on the team merges into the mainline at least daily, and every merge is verified by an automated build and tests.",
      },
      {
        term: "Semantic conflict",
        gloss:
          "A conflict git merges cleanly while the merged code fails to compile or behaves differently.",
      },
      {
        term: "Integration build",
        gloss:
          "The build of the merged mainline code; the integration is complete only once it is green.",
      },
      {
        term: "Self-testing build",
        gloss: "A build that runs the automated tests too, so it fails when the code breaks.",
      },
    ],
    chapters: [
      {
        keyword: "Long-lived branch",
        title: "Work on your own branch for a week, then merge it all",
        scene: "weekly",
        body: [
          "This entry's record is a constructed example. In a small Go shop module, four developers, ana, ben, cho and dan, each write one change a day for five days: added routes, changed settings, a renamed function, new report functions and a new test. The same changes were replayed twice in a temporary git repository, and every merge ran the steps of this entry's ci.yml (go vet, go build, go test).",
          "In the first replay the four worked on **long-lived branches** split from the mainline on day 1 and merged one after another on day 5. All 20 builds of their own branches were green. Fowler calls running a build on a feature branch semi-integration, and answers that it is not Continuous Integration. Merging, 3 of the 4 merges conflicted, and 28 lines in 4 files ended up inside conflict markers. Dan, who merged last, alone had 15 lines in two files.",
        ],
        note: {
          kind: "limit",
          text: "Martin Fowler writes that conflicts that stay undetected for weeks can be very hard to resolve. What if the merges came before the conflicts piled up? That is **Continuous Integration**.",
        },
      },
      {
        keyword: "Continuous Integration",
        title: "Merge into the mainline every day",
        scene: "daily",
        body: [
          "Fowler defines **Continuous Integration** as a practice where each member of a team merges their changes into a codebase together with their colleagues' changes at least daily, and writes that Kent Beck developed it as part of Extreme Programming in the 1990s. His rule of thumb is that every developer commits to the mainline every day.",
          "In the second replay the four started every morning from the mainline and merged one after another in the evening. Merges grew to 20; 5 of them conflicted, each in 1 file, 12 lines in all. Four times two people had each appended a line at the end of the route list on the same day, and once two settings constants on adjacent lines changed. Fowler writes that it's much easier to combine a few hours' work than several days'.",
        ],
        note: {
          kind: "limit",
          text: "The only conflicts git sees are textual ones, the same fragment edited two ways. When git merges cleanly and the code breaks, what tells you?",
        },
      },
      {
        keyword: "Semantic conflict",
        title: "Code that merges cleanly and still breaks",
        scene: "semantic",
        body: [
          "Fowler's example is a colleague renaming a function that my newly added code calls, and he notes that in a statically typed language a compilation failure may reveal it. In this record ana renamed price.Total to price.Sum on day 1, and cho called that function from report functions on days 1, 2, 4 and 5 by the name his checkout showed. Ben added a test on day 2 that an order just below the free shipping line pays shipping, and dan lowered that line from 50,000 to 40,000 on day 3. Git merged both without a conflict.",
          "Merging daily, go vet stopped cho's day 1 merge with undefined: price.Total, and cho fixed 1 call site. From day 2 his checkout had price.Sum. Dan's own branch build already failed ben's test on day 3. Merging after a week, both **semantic conflicts** surfaced only on day 5, and cho had 4 call sites written over four days to fix.",
        ],
        note: {
          kind: "limit",
          text: "Build and tests found both conflicts, not git. So every merge has to run the same build. That build is the **integration build**.",
        },
      },
      {
        keyword: "Integration build",
        title: "Run the same build on every merge",
        scene: "gate",
        body: [
          "Fowler writes that every time the mainline receives a commit, the CI service checks out the head of the mainline and builds it, and only once this **integration build** is green is the integration complete. Quoting Kent Beck, nobody has a higher priority task than fixing the build, and usually the best way to fix it is to revert the latest commit. For build time, he finds the XP guideline of a ten minute build perfectly within reason for most projects.",
          "This record built the merged result before the mainline moved. GitHub's merge queue likewise runs required checks on a temporary branch with the changes ahead in the queue, and removes a failing pull request from the queue. Merging daily, 2 of 22 integration builds were red, and both times the rebuild after the fix was green, so the mainline never broke. Google's TAP handles more than 50,000 unique changes a day, and a change that passes its fast presubmit has a 95%+ likelihood of passing the rest of the tests.",
        ],
        note: {
          kind: "limit",
          text: "What stopped dan's change was a single test ben wrote two days before. Without that test, what would the integration build have seen?",
        },
      },
      {
        keyword: "Self-testing build",
        title: "A build catches only what its tests check",
        scene: "untested",
        body: [
          "Dan's day 3 change alone went on top of the starting state, which has no test of ben's, and ran the same build. Go vet, go build and go test were all green. By the code, a 49,000 order loses its shipping charge (computed, not measured in the run), and no test checked that line. Fowler calls self-testing code a necessary prerequisite of Continuous Integration, and writes that a sound test suite would never allow any damage without a test turning red. [Test-Driven Development](test-driven-development) is one way to get such tests.",
          "Fowler names where Continuous Integration isn't a good fit: teams not working on the product full-time, as in a classical open-source project whose maintainers spend a few hours a week, and teams without the skill to follow the necessary practices. He also writes that a pull request waiting for review before it merges can take hours or days, breaking the timing that makes Continuous Integration work. Unfinished features are hidden behind [feature flags](feature-flag) or branch by abstraction and merged daily anyway. A mainline merged daily is where [Continuous Delivery](continuous-delivery), always ready to release, starts.",
        ],
      },
    ],
  },
};
