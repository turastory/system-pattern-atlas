import type { SceneId } from "@/entities/pattern/catalog/trunk-based-development/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/trunk-based-development.tsv
// 기록한 실행: research/verify/trunk-based-development/run.sh (results.tsv, recordedRuns.ts).
// 세 개발자의 5일 작업은 이 항목을 위해 만든 예이고, 실행은 한 머신의 로컬 실행입니다.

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
        term: "기능 브랜치",
        gloss:
          "한 기능의 작업을 모두 자기 브랜치에 두고, 기능이 끝나면 메인라인에 합치는 방식입니다.",
      },
      {
        term: "트렁크 기반 개발",
        gloss:
          "개발자들이 트렁크라는 한 브랜치에서 협업하고, 브랜치를 쓰더라도 며칠 안에 트렁크에 합치는 브랜치 모델입니다.",
      },
      {
        term: "피처 플래그",
        gloss: "코드는 합치고 내보내되, 기능을 켤지는 설정으로 정하는 스위치입니다.",
        slug: "feature-flag",
      },
      {
        term: "추상화 브랜치",
        gloss:
          "바꿀 코드를 추상화로 감싸고 새 구현을 그 뒤에서 만든 다음 전환해, 오래 걸리는 교체를 트렁크에서 해내는 기법입니다.",
      },
      {
        term: "사전 통합 리뷰",
        gloss: "변경을 메인라인에 합치기 전에 다른 사람이 검토하는 절차입니다.",
      },
    ],
    chapters: [
      {
        keyword: "기능 브랜치",
        title: "기능이 끝날 때까지 브랜치에 두기",
        scene: "feature",
        body: [
          "이 항목의 기록은 설명을 위해 만든 예입니다. 작은 Go 체크아웃 패키지에서 ana, ben, cho 세 사람이 월요일부터 금요일까지 일합니다. ana는 5일 걸리는 쿠폰 기능을, ben은 가격 계산 교체를, cho는 하루짜리 작은 변경을 맡습니다. 같은 계획을 임시 git 저장소에서 두 번 재생했고, 합칠 때마다 main에서 go test를 돌렸습니다.",
          "첫 번째 재생은 **기능 브랜치**입니다. Martin Fowler는 한 기능의 모든 작업을 자기 브랜치에 두고 기능이 끝나면 메인라인에 합치는 방식으로 정의합니다. ana의 feature/coupon은 첫 커밋 뒤 103시간 만에 합쳐졌고, 그사이 main은 커밋 12개만큼 앞서 갔습니다. 갈라진 뒤 브랜치는 46줄, main은 43줄을 바꿨고, 두 쪽이 함께 고친 파일이 4개였습니다. 합치자 파일 2개에서 7줄이 충돌했습니다. 이 병합 직후 cho의 하루짜리 브랜치도 2줄이 충돌했습니다.",
        ],
        note: {
          kind: "limit",
          text: "Fowler는 통합을 자주 하면 병합 횟수는 늘지만 병합의 복잡도와 위험이 줄고, 나쁜 병합을 몇 번 겪은 팀은 통합을 꺼리게 된다고 씁니다. 그렇다면 기능이 끝나기 전에 매일 합치면 어떨까요? 이것이 **트렁크 기반 개발**입니다.",
        },
      },
      {
        keyword: "트렁크 기반 개발",
        title: "하루 안에 트렁크에 합치기",
        scene: "trunk",
        body: [
          "trunkbaseddevelopment.com은 **트렁크 기반 개발**을 개발자들이 트렁크라는 한 브랜치에서 협업하는 브랜치 모델로 정의합니다. 짧은 기능 브랜치는 한 사람(짝 프로그래밍이면 두 사람)이 쓰고 며칠 안에 닫으며, 이틀을 넘기면 장수 기능 브랜치가 될 위험이 있다고 씁니다. Fowler는 사람들이 [지속적 통합](continuous-integration) 대신 이 이름을 쓰기 시작했다고 적습니다. DORA는 활성 브랜치를 셋 이하로 두고 하루에 적어도 한 번 트렁크에 합치라고 권합니다.",
          "두 번째 재생에서는 모든 변경이 아침에 main에서 갈라져 그날 저녁 합쳐졌습니다. 병합은 7번에서 14번으로 늘었고, 가장 오래 산 브랜치는 7시간, 충돌은 0번이었습니다. 병합 전마다 이 항목의 branch-age.yml 검사 단계를 로컬에서 돌렸습니다. 48시간 제한은 trunkbaseddevelopment.com의 이틀(two days)을 이 항목이 시간으로 옮긴 값입니다. 기능 브랜치 쪽에서는 쿠폰(103시간)과 가격(54시간) 브랜치가 걸렸고, 이쪽에서는 모두 통과했습니다.",
        ],
        note: {
          kind: "limit",
          text: "ana의 쿠폰 계산은 2일째부터 main에 있었지만 30% 상한은 4일째에야 들어왔습니다. 2일째 저녁 main의 쿠폰 코드를 켜고 50,000짜리 장바구니에 SAVE90을 넣자 5,000이 나왔습니다. 끝나지 않은 기능을 매일 합치면서 사용자에게는 숨기려면 어떻게 해야 할까요?",
        },
      },
      {
        keyword: "피처 플래그",
        title: "끝나지 않은 기능을 꺼 둔 채 합치기",
        scene: "flag",
        body: [
          "ana는 첫날 __Flags.Coupons__를 만들고 2일째 쿠폰 계산을 그 조건 안에 넣었습니다. 이 **피처 플래그**는 SHOP_COUPONS=on일 때만 켜집니다. trunkbaseddevelopment.com은 꺼 둔 코드를 운영에 내보내 두면 A/B 테스트나 베타처럼 일부 사용자에게 켤 수 있다고 씁니다. Facebook은 많은 변경을 __Gatekeeper__ 뒤에 두고, 문제가 생기면 되돌리는 대신 끕니다.",
          "매일 저녁 같은 장바구니를 main에서 계산했습니다. 플래그를 끈 채로는 5일 내내 50,000이었습니다. 켜면 2일째와 3일째 5,000, 상한이 들어온 4일째부터 35,000이었습니다. 플래그가 꺼진 동작을 확인하는 테스트도 2일째부터 병합마다 통과했습니다.",
        ],
        note: {
          kind: "limit",
          text: "플래그는 새 기능을 숨기지만, 모두가 부르는 기존 코드를 바꾸는 일은 숨기기 어렵습니다. ben의 가격 계산 교체가 그렇습니다. 옛 코드와 새 코드를 함께 두고 한 줄로 바꿔 끼우면 어떨까요? 이것이 **추상화 브랜치(branch by abstraction)**입니다.",
        },
      },
      {
        keyword: "추상화 브랜치",
        title: "추상화 뒤에서 구현 바꿔 끼우기",
        scene: "abstraction",
        body: [
          "trunkbaseddevelopment.com은 **추상화 브랜치**를 끝나는 데 오래 걸리는 변경을 트렁크에서 해내는 기법으로 설명하고, 이름은 2007년 Stacy Curl이 붙였다고 적습니다. 바꿀 코드를 추상화로 감싸 커밋하고, 두 번째 구현을 쓰고, 스위치를 켜고, 옛 구현을 지우고, 원하면 추상화도 지웁니다. 그동안 트렁크는 운영에 나갈 수 있는 상태를 지키고, 이전은 멈췄다가 다시 할 수 있습니다.",
          "ben은 1일째 기존 계산을 __Pricer__ 인터페이스 뒤로 옮겼습니다(바뀐 줄 25줄). 2일째 쓰이지 않는 bulkPricer와 테스트를 더했고(43줄), 3일째 한 줄을 바꿔 전환했고(2줄), 4일째 옛 linePricer를 지웠습니다(11줄). 네 번의 병합 뒤 go test는 모두 통과했습니다. 기능 브랜치 쪽에서는 같은 교체가 54시간 동안 브랜치에 있다가 한 번에 36줄로 합쳐졌습니다.",
        ],
        note: {
          kind: "cost",
          text: "두 구현이 함께 있는 동안 코드가 늘고, 스위치와 플래그는 나중에 치워야 합니다. 매일 합치는 방식에는 그 밖에 어떤 비용이 들까요?",
        },
      },
      {
        keyword: "사전 통합 리뷰",
        title: "잦은 병합과 플래그 정리의 대가",
        scene: "cost",
        body: [
          "트렁크 쪽 병합은 14번으로 기능 브랜치 쪽의 두 배였습니다. 병합마다 리뷰와 빌드를 한 번씩 거친다면 그 횟수도 두 배입니다. trunkbaseddevelopment.com은 짧은 브랜치도 우선순위를 둔 코드 리뷰를 거쳐 합쳐야 하고, 리뷰를 기다리는 시간도 이틀 안에 든다고 씁니다. Fowler는 **사전 통합 리뷰**가 통합에 늘 지연을 더한다고 쓰고, DORA는 무거운 코드 리뷰 절차를 흔한 함정으로 꼽습니다.",
          "5일째 main에는 Flags.Coupons 참조가 파일 3개에 7곳 있었습니다. 6일째 쿠폰을 모두에게 켠 뒤 ana는 플래그 파일, 조건문, 꺼진 경우의 테스트를 지웠고, 이 정리 브랜치는 26줄을 바꿨습니다. trunkbaseddevelopment.com은 플래그가 쌓이고 잊히기 쉬우니 삭제를 검토할 날짜를 정해 두라고 권하고, 예상되는 플래그 조합을 CI가 지켜야 한다고 씁니다. 이 기록도 5일째 main을 플래그를 끈 채와 켠 채로 각각 테스트했습니다.",
          "트렁크에서 내보낸 버전을 고칠 때는 수정을 트렁크에 먼저 넣고 릴리스 브랜치로 cherry-pick합니다. 반대로 릴리스 브랜치에서 먼저 고치면 트렁크에 옮기는 일을 잊기 쉽고, 잊으면 몇 주 뒤 운영에서 회귀가 납니다. 오래 사는 develop과 릴리스 브랜치를 두는 모델은 [Git Flow](gitflow)에서 다룹니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Feature Branching",
        gloss:
          "Putting all work for a feature on its own branch and integrating it into the mainline when the feature is complete.",
      },
      {
        term: "Trunk-Based Development",
        gloss:
          "A branching model where developers collaborate on code in a single branch called trunk, and any branch merges back within a couple of days.",
      },
      {
        term: "Feature Flag",
        gloss:
          "A switch that lets code be merged and shipped while configuration decides whether the feature is on.",
        slug: "feature-flag",
      },
      {
        term: "Branch by Abstraction",
        gloss:
          "Wrapping the code to be replaced in an abstraction, building the new implementation behind it and switching over, so a long change happens on trunk.",
      },
      {
        term: "Pre-Integration Review",
        gloss: "Someone else reviewing a change before it is integrated into the mainline.",
      },
    ],
    chapters: [
      {
        keyword: "Feature Branching",
        title: "Keep the work on a branch until the feature is done",
        scene: "feature",
        body: [
          "The record in this entry is a constructed example. Three people, ana, ben and cho, change a small Go checkout package from Monday to Friday. ana builds a coupon feature that takes five days, ben replaces the pricing code, and cho makes small one-day changes. The same plan was played twice in a temporary git repository, with go test on main after every merge.",
          "The first play is **Feature Branching**. Martin Fowler defines it as putting all work for a feature on its own branch and integrating into mainline when the feature is complete. ana's feature/coupon merged 103 hours after its first commit, and by then main was 12 commits ahead. Since they split, the branch had changed 46 lines and main 43, and both sides had touched 4 files. The merge left 7 lines in conflict in 2 files. cho's one-day branch, merged right after, then conflicted on 2 lines.",
        ],
        note: {
          kind: "limit",
          text: "Fowler writes that frequent integration increases the frequency of merges but reduces their complexity and risk, and that teams who get a couple of bad merge experiences tend to be wary of integration. What if the work merged every day, before the feature is done? That is **Trunk-Based Development**.",
        },
      },
      {
        keyword: "Trunk-Based Development",
        title: "Merge into trunk within the day",
        scene: "trunk",
        body: [
          "trunkbaseddevelopment.com defines **Trunk-Based Development** as a source-control branching model where developers collaborate on code in a single branch called trunk. A short-lived feature branch has one developer (two when pairing) and should only last a couple of days; any longer than two days risks it becoming a long-lived feature branch. Fowler notes that some people started to use the term instead of [Continuous Integration](continuous-integration). DORA recommends three or fewer active branches and merging branches to trunk at least once a day.",
          "In the second play every change split from main in the morning and merged that evening. Merges went from 7 to 14, the oldest branch lived 7 hours, and nothing conflicted. Before each merge the check step of the entry's branch-age.yml ran locally. Its 48 hour limit is this entry's reading of the two days on trunkbaseddevelopment.com. On the feature branch side the check stopped the coupon (103 hours) and pricing (54 hours) branches; here every branch passed.",
        ],
        note: {
          kind: "limit",
          text: "ana's coupon code was on main from day 2, but the 30% cap arrived only on day 4. On the evening of day 2, with the coupon code switched on, a 50,000 cart with SAVE90 came to 5,000. How can unfinished work merge every day and still stay hidden from users?",
        },
      },
      {
        keyword: "Feature Flag",
        title: "Merge the unfinished feature switched off",
        scene: "flag",
        body: [
          "On day 1 ana added __Flags.Coupons__, and on day 2 she put the coupon arithmetic inside it. This **feature flag** is on only with SHOP_COUPONS=on. trunkbaseddevelopment.com writes that pushing code that's turned off into production allows you to turn it on for a subset of users, as in A/B testing and betas. Facebook keeps many changes behind __Gatekeeper__ and switches it off instead of reverting when a problem appears.",
          "Every evening the same cart was priced on main. With the flag off it was 50,000 all five days. With it on, it was 5,000 on days 2 and 3, and 35,000 from day 4, when the cap arrived. A test of the flag-off behaviour passed on every merge from day 2.",
        ],
        note: {
          kind: "limit",
          text: "A flag hides a new feature, but a change to existing code that everyone calls is hard to hide that way. ben's pricing replacement is one. What if the old and new code lived side by side and one line swapped them? That is **Branch by Abstraction**.",
        },
      },
      {
        keyword: "Branch by Abstraction",
        title: "Swap the implementation behind an abstraction",
        scene: "abstraction",
        body: [
          "trunkbaseddevelopment.com describes **Branch by Abstraction** as a set-piece technique to effect a longer-to-complete change in the trunk, named by Stacy Curl in 2007. Introduce an abstraction around the code to be replaced and commit it, write a second implementation, flip the switch on, remove the old implementation, and optionally remove the abstraction. Trunk stays able to go live throughout, and the migration can be paused and resumed later.",
          "On day 1 ben moved the existing pricing behind a __Pricer__ interface (25 lines changed). On day 2 he added an unused bulkPricer with its tests (43 lines), on day 3 he switched over by changing one line (2 lines), and on day 4 he deleted the old linePricer (11 lines). go test passed after all four merges. On the feature branch side the same replacement sat on a branch for 54 hours and merged as one 36 line change.",
        ],
        note: {
          kind: "cost",
          text: "While both implementations exist there is more code, and switches and flags have to be removed later. What else does merging every day cost?",
        },
      },
      {
        keyword: "Pre-Integration Review",
        title: "The price of frequent merges and flag cleanup",
        scene: "cost",
        body: [
          "Trunk took 14 merges, twice as many as feature branching. If every merge goes through a review and a build, those double too. trunkbaseddevelopment.com writes that a short-lived branch only counts as Trunk-Based Development if integrated after a prioritized [code review](code-review), and that time spent waiting for review counts toward the couple of days. Fowler writes that **Pre-Integration Review** always introduces some latency into integration, and DORA lists an overly heavy code-review process as a common pitfall.",
          "On day 5 main held 7 references to Flags.Coupons in 3 files. On day 6, with coupons on for everyone, ana deleted the flag file, the condition and the flag-off test; that cleanup branch changed 26 lines. trunkbaseddevelopment.com warns that flags get put into codebases and often get forgotten, suggests a review-for-delete date, and says CI should guard the reasonable expected permutations of flags. This record tested day 5's main once with the flag off and once with it on.",
          "To fix a version released from trunk, the fix goes to trunk first and is cherry-picked to the release branch. Fixing the release branch first makes it easy to forget trunk, and forgetting means a regression in production some weeks later. The model with a long-lived develop branch and release branches is covered in [Git Flow](gitflow).",
        ],
      },
    ],
  },
};
