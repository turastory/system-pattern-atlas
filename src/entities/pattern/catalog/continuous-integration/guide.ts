import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/continuous-integration.tsv
// 실행 기록: research/verify/continuous-integration (만든 예, Go 1.26.0, git 2.54.0,
// actionlint 1.7.7, Apple M4 Pro 한 대; evidence/verify/continuous-integration)
export const guide: PatternGuide = {
  origin:
    "Martin Fowler는 Kent Beck이 1990년대 익스트림 프로그래밍의 일부로 지속적 통합을 발전시켰다고 적습니다. Fowler와 Matthew Foemmel은 2000년 글에서 Thoughtworks의 큰 프로젝트에 도입한 경험을 썼고, Fowler는 2024년 1월 이 글을 크게 고쳐 다시 냈습니다.",
  whenToUse: [
    "여러 사람이 같은 코드베이스를 매일 바꿀 때. Fowler는 며칠 치 작업보다 몇 시간 치 작업을 합치기가 훨씬 쉽다고 씁니다. 이 항목의 만든 예에서 같은 5일 작업을 매일 합치자 충돌 줄이 12줄, 5일째 한 번에 합치자 28줄이었습니다.",
    "git이 못 보는 충돌을 빨리 찾아야 할 때. 함수 이름 변경과 옛 이름 호출처럼 깔끔하게 합쳐지고도 깨지는 충돌은 합친 코드의 빌드와 테스트만 드러냅니다. 이 항목의 기록에서 매일 합친 쪽은 이런 충돌을 생긴 날 찾았고, 일주일 뒤 합친 쪽은 5일째 찾아 호출 4곳을 고쳤습니다.",
    "메인을 언제든 내보낼 수 있게 두고 싶을 때. Fowler는 DORA 연구에서 활성 브랜치가 셋 이하인 팀의 성과가 더 높았다고 소개합니다. 매일 합친 메인은 지속적 전달의 출발점입니다.",
  ],
  whenNotToUse: [
    "자체 테스트 코드가 없을 때. Fowler는 자체 테스트 코드를 지속적 통합의 필수 전제로 꼽습니다. 이 항목의 기록에서 경계를 확인하는 테스트가 없는 상태에 같은 설정 변경을 올리자 통합 빌드의 세 단계가 모두 초록이었습니다.",
    "전형적인 오픈소스처럼 팀이 제품에 전업으로 매달리지 않을 때. Fowler는 지속적 통합이 헌신적이고 숙련된 팀에 맞다고 봅니다. 관리자 한두 명이 일주일에 몇 시간만 쓰고 기여자가 많은 오픈소스에서는 지속적 통합이 현실적이지 않고, 이런 환경에서 기능 브랜치와 pull request 방식이 나왔다고 씁니다.",
    "통합 빌드가 오래 걸리거나 깨진 채로 둘 때. Fowler는 XP의 10분 빌드 지침이 대부분의 프로젝트에 합리적이라고 보고, Kent Beck의 말대로 빌드를 고치는 일보다 우선인 일은 없다고 씁니다. Google의 TAP도 변경을 묶어 돌리면 어느 변경이 실패를 낳았는지 가리기 어려워진다고 적습니다.",
    "합치기 전마다 리뷰를 기다려야 할 때. Fowler는 pull request 리뷰가 리뷰어를 찾고 일정을 맞추고 답을 기다리는 데 몇 시간이나 며칠이 걸려 지속적 통합의 박자를 깨뜨릴 수 있다고 씁니다.",
  ],
  cases: [
    {
      title: "Thoughtworks: 50명이 하루 수십 번 빌드한 2000년 프로젝트",
      scenario:
        "Fowler와 Foemmel은 50명이 약 20만 줄의 코드를 다루는 Thoughtworks 프로젝트에서 하루 수십 번 빌드했다고 적습니다. 매일 빌드는 최소라고 보고, 빌드 도구는 Jinx에서 오픈소스 Ant로 옮겼습니다.",
      sourceLabel:
        "Martin Fowler, Matthew Foemmel: Continuous Integration (original version, 2000)",
      sourceUrl: "https://martinfowler.com/articles/originalContinuousIntegration.html",
    },
    {
      title: "Google TAP: 하루 5만 개 넘는 변경의 presubmit과 post-submit",
      scenario:
        "Google의 TAP은 하루 50,000개가 넘는 고유 변경과 40억 개가 넘는 테스트 케이스를 돌립니다. 팀마다 빠른 테스트 일부를 제출 전에 돌리고, 이를 통과한 변경은 95% 넘게 나머지 테스트도 통과합니다. 제출 뒤에는 영향받는 테스트를 모두 돌리고, 실패한 묶음은 변경 하나씩 나눠 원인을 찾으며, 확신이 높으면 자동으로 되돌립니다.",
      sourceLabel: "Software Engineering at Google, Chapter 23: Continuous Integration",
      sourceUrl: "https://abseil.io/resources/swe-book/html/ch23.html",
    },
    {
      title: "Google Takeout: 제출 전 샌드박스로 밤마다 깨지던 배포 줄이기",
      scenario:
        "Takeout 팀은 설정 문제로 개발 배포가 거의 매일 밤 깨졌습니다. 제출 전에 샌드박스 환경에서 서버를 띄워 보게 하자 설정 때문에 깨지는 서버의 95%를 막았고, 밤 배포 실패가 50% 줄었습니다. 엔드투엔드 테스트를 2시간마다 도는 post-submit으로 옮기자 원인 후보가 12분의 1로 줄었습니다.",
      sourceLabel: "Software Engineering at Google, Chapter 23: Continuous Integration",
      sourceUrl: "https://abseil.io/resources/swe-book/html/ch23.html",
    },
    {
      title: "GitHub merge queue: 앞선 변경과 합친 상태로 검사하기",
      scenario:
        "merge queue는 pull request를 대기열 앞의 변경과 함께 대상 브랜치의 최신 버전에 올린 임시 브랜치에서 필수 검사를 돌립니다. 검사가 실패하면 그 pull request를 대기열에서 빼고 남은 것으로 임시 브랜치를 다시 만듭니다. GitHub Actions 워크플로는 merge_group 이벤트로 실행되어야 합니다.",
      sourceLabel: "GitHub Docs: Managing a merge queue",
      sourceUrl:
        "https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue",
    },
  ],
  alternatives: [
    {
      name: "지속적 전달",
      slug: "continuous-delivery",
      reason:
        "지속적 전달은 지속적 통합 위에 섭니다. 매일 합치고 자동 빌드와 테스트로 확인한 메인을 언제든 운영에 내보낼 수 있게 배포 파이프라인으로 잇습니다.",
    },
    {
      name: "테스트 주도 개발",
      slug: "test-driven-development",
      reason:
        "함께 씁니다. 지속적 통합은 자체 테스트 코드를 전제로 하고, TDD는 그런 테스트를 얻는 방법 중 하나입니다.",
    },
    {
      name: "피처 플래그",
      slug: "feature-flag",
      reason:
        "끝나지 않은 기능을 숨긴 채 매일 합치게 합니다. Fowler는 피처 플래그와 branch by abstraction을 진행 중인 작업을 숨기는 방법으로 듭니다.",
    },
    {
      name: "트렁크 기반 개발",
      slug: "trunk-based-development",
      reason:
        "함께 씁니다. 짧은 브랜치를 자주 메인에 합쳐야 지속적 통합이 실제로 이루어집니다. Fowler는 기능 브랜치에서 빌드를 돌리는 것을 semi-integration이라 부르고 지속적 통합과 구분합니다.",
    },
  ],
};
