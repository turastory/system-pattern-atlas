import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/gitflow.tsv
// 실행 기록: research/verify/gitflow (만든 예, Go 1.26.0, git 2.54.0, actionlint 1.7.7,
// Apple M4 Pro 한 대; evidence/verify/gitflow)
export const guide: PatternGuide = {
  origin:
    "Vincent Driessen이 2010년 1월 글 A successful Git branching model에서 제안한 브랜치 모델입니다. 이 모델의 저장소 조작을 명령으로 묶은 git 확장 nvie/gitflow가 있었고, 그 저장소는 2025년 10월 보관 처리되어 git-flow-next를 안내합니다. Driessen은 2020년 글 머리에 반성을 덧붙여, 지속적으로 전달하는 팀에는 더 단순한 흐름을 권했습니다.",
  whenToUse: [
    "명시적으로 버전을 매겨 내보내는 소프트웨어일 때. Driessen은 2020년 반성에서 이런 소프트웨어라면 git-flow가 여전히 맞을 수 있다고 씁니다. Martin Fowler도 git-flow가 운영에 여러 버전이 나가 있는 프로젝트를 위해 설계되었다고 설명합니다.",
    "운영 중인 버전을 다음 릴리스와 따로 고쳐야 할 때. 핫픽스 브랜치는 main에서 갈라지므로 develop에 쌓인 기능을 끌고 오지 않습니다. 이 항목의 기록에서 1.0.1은 배송비 버그만 고쳤고, develop의 쿠폰과 익스프레스 기능은 1.1.0에 들어갔습니다.",
    "릴리스마다 안정화 기간을 두어야 할 때. 릴리스 브랜치에는 버그 수정과 릴리스 준비만 들어가고 큰 새 기능은 금지되므로, 그동안 develop은 다음 릴리스의 기능을 계속 받습니다.",
  ],
  whenNotToUse: [
    "웹 앱처럼 지속적으로 전달할 때. Driessen은 웹 앱이 대개 지속적으로 전달되고 되돌리지 않으며 여러 버전을 지원할 필요가 없다고 보고, GitHub flow 같은 훨씬 단순한 흐름을 권합니다. Fowler는 운영 버전이 하나인 웹 앱에서는 이 구조가 필요 이상으로 복잡해지기 쉽다고 씁니다.",
    "핫픽스를 두 곳에 합치는 일을 기억에만 맡길 때. Fowler는 릴리스 브랜치의 수정을 메인라인에 옮기는 일은 잊기 쉽다고 씁니다. 이 항목의 기록에서 핫픽스를 main에만 합치고 릴리스 병합의 충돌을 릴리스 쪽으로 풀자 1.1.0에서 배송비 버그가 돌아왔습니다. release-guard.yml의 검사 단계를 로컬에서 돌리자 그 릴리스 브랜치에서 실패했습니다.",
    "기능 브랜치가 오래 살 때. Atlassian은 기능이 끝날 때까지 병합을 미루는 장수 기능 브랜치가 병합에 더 많은 협업을 요구하고, 트렁크 브랜치에서 벗어날 위험이 크며, 충돌하는 변경을 들일 수 있다고 설명합니다. Gitflow가 CI/CD와 함께 쓰기 어려울 수 있다고도 씁니다.",
  ],
  cases: [
    {
      title: "git-flow 확장 (nvie/gitflow)",
      scenario:
        "Driessen의 브랜치 모델을 위한 고수준 저장소 조작을 git 확장으로 제공했습니다. git flow init, feature, release, hotfix마다 start와 finish 명령이 있습니다. 저장소는 2025년 10월 14일 보관 처리되어 더는 유지되지 않으며, README는 git-flow-next를 안내합니다.",
      sourceLabel: "GitHub: nvie/gitflow",
      sourceUrl: "https://github.com/nvie/gitflow",
    },
    {
      title: "Atlassian: Gitflow workflow 튜토리얼",
      scenario:
        "Gitflow를 레거시 Git 워크플로로 부릅니다. 트렁크 기반 워크플로에 밀려 인기가 떨어졌다고 씁니다. 핫픽스는 main에서 갈라져 main과 develop 양쪽에 합치고 main에 새 버전 태그를 답니다.",
      sourceLabel: "Atlassian Git tutorials: Gitflow workflow",
      sourceUrl: "https://www.atlassian.com/git/tutorials/comparing-workflows/gitflow-workflow",
    },
    {
      title: "Facebook: 릴리스 브랜치에서 master로",
      scenario:
        "웹 프런트엔드를 master에서 바로 내보내는 방식으로 옮겼습니다. 그전에는 master와 릴리스 브랜치 전략으로 하루 세 번 내보내며, 엔지니어가 요청한 cherry-pick을 릴리스 브랜치에 넣었습니다. 한 주 푸시가 diff 10,000개에 이르기도 하자 수작업 조율을 지속할 수 없다고 봤습니다.",
      sourceLabel: "Engineering at Meta: Rapid release at massive scale (2017)",
      sourceUrl: "https://engineering.fb.com/2017/08/31/web/rapid-release-at-massive-scale/",
    },
  ],
  alternatives: [
    {
      name: "트렁크 기반 개발",
      slug: "trunk-based-development",
      reason:
        "깃 플로 대신 고를 수 있는 브랜치 전략입니다. 긴 develop과 릴리스 브랜치 대신 짧은 브랜치를 메인에 바로 합칩니다. 트렁크에서는 수정이 트렁크에 먼저 들어가고 릴리스 브랜치로 cherry-pick되므로, 다음 릴리스가 수정을 저절로 갖습니다.",
    },
    {
      name: "GitHub flow",
      reason:
        "가벼운 브랜치 기반 흐름입니다. 브랜치를 만들고, 바꾸고, pull request로 리뷰받고, 기본 브랜치에 합치고, 브랜치를 지웁니다. Driessen이 2020년 반성에서 지속적으로 전달하는 팀에 권한 예입니다.",
    },
    {
      name: "지속적 전달",
      slug: "continuous-delivery",
      reason:
        "메인라인을 언제든 운영에 내보낼 수 있게 둡니다. 그러면 별도의 develop과 릴리스 브랜치가 필요 없어집니다. Driessen은 지속적으로 전달하는 팀이라면 훨씬 단순한 흐름을 쓰라고 권합니다.",
    },
    {
      name: "유의적 버전",
      slug: "semantic-versioning",
      reason:
        "릴리스 브랜치와 태그를 버전 번호 단위로 관리합니다. git-flow의 릴리스와 핫픽스 브랜치 이름과 태그가 그 버전 번호입니다.",
    },
  ],
};
