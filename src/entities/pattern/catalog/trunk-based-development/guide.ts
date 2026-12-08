import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/trunk-based-development.tsv
// 실행 기록: research/verify/trunk-based-development (만든 예, Go 1.26.0, git 2.54.0,
// actionlint 1.7.7, Apple M4 Pro 한 대; evidence/verify/trunk-based-development)
export const guide: PatternGuide = {
  origin:
    "trunkbaseddevelopment.com은 트렁크 기반 개발을 개발자들이 트렁크라는 한 브랜치에서 협업하는 브랜치 모델로 정의하고, 지속적 통합을 가능하게 하는 핵심 요소로 봅니다. Martin Fowler는 2020년 글 Patterns for Managing Source Code Branches에서 일부 사람들이 지속적 통합 대신 이 이름을 쓰기 시작했다고 적고, 하루 미만의 짧은 브랜치를 높은 성과와 연결한 2016년 State of DevOps 보고서를 인용합니다.",
  whenToUse: [
    "여러 사람이 같은 코드를 매일 바꿀 때. Fowler는 통합을 자주 하면 병합 횟수는 늘지만 병합의 복잡도와 위험이 준다고 씁니다. 이 항목의 만든 예에서 103시간 산 쿠폰 브랜치는 파일 2개에서 7줄이 충돌했고, 같은 작업을 그날그날 합친 쪽은 14번 병합에 충돌이 없었습니다.",
    "메인라인을 언제든 내보낼 수 있게 두고 싶을 때. DORA는 2016년과 2017년 데이터에서 활성 브랜치 셋 이하, 하루 한 번 이상 트렁크 병합, 코드 동결 없음이 더 높은 전달 성과와 운영 성과로 이어졌다고 설명합니다. trunkbaseddevelopment.com은 트렁크 기반 개발을 지속적 통합과 지속적 전달의 핵심 요소로 봅니다.",
    "끝나지 않은 작업을 플래그나 추상화 뒤에 둘 수 있을 때. 이 항목의 기록에서 쿠폰 기능은 2일째부터 main에 있었지만 플래그를 끈 동안 50,000짜리 장바구니의 가격은 5일 내내 그대로였고, 가격 계산 교체는 추상화 브랜치로 네 번에 나눠 합쳤습니다.",
  ],
  whenNotToUse: [
    "리뷰가 며칠씩 걸릴 때. trunkbaseddevelopment.com은 리뷰를 기다리는 시간도 짧은 브랜치의 이틀 안에 든다고 씁니다. DORA는 무거운 코드 리뷰 절차가 변경을 묶게 만들어 리뷰를 더 크고 느리게 한다고 설명합니다. 이 항목의 기록에서 트렁크 쪽 병합은 14번으로 기능 브랜치 쪽 7번의 두 배였습니다.",
    "합치기 전에 자동 테스트를 돌리지 않을 때. DORA는 커밋 전에 자동 테스트를 돌리지 않는 팀은 트렁크를 깨뜨릴 위험이 있다고 꼽습니다. trunkbaseddevelopment.com은 개발자가 두어 명을 넘으면 빌드 서버를 연결해야 한다고 씁니다.",
    "플래그를 치울 여유가 없을 때. trunkbaseddevelopment.com은 플래그가 쌓이고 잊히기 쉬우니 삭제를 검토할 날짜를 정해 두라고 권하고, 예상되는 플래그 조합을 CI가 지켜야 한다고 씁니다. 이 항목의 기록에서 5일째 main에는 플래그 참조가 파일 3개에 7곳 있었고, 정리 브랜치가 26줄을 바꿨습니다.",
  ],
  cases: [
    {
      title: "Google: 약 5만 명이 쓰는 모노레포의 트렁크",
      scenario:
        "약 5만 명의 엔지니어가 한 저장소를 함께 씁니다. 사람과 반자동 프로세스를 합쳐 영업일마다 커밋 6만에서 7만 개가 들어옵니다. 개발 브랜치는 최소로 두거나 아주 짧게 쓰고, 약 1,000개 팀 중 장수 개발 브랜치를 둔 팀은 두어 개뿐입니다. 릴리스 브랜치에는 트렁크의 수정을 cherry-pick하고 트렁크에 다시 합치지 않습니다.",
      sourceLabel:
        "Software Engineering at Google, Chapter 16: Version Control and Branch Management",
      sourceUrl: "https://abseil.io/resources/swe-book/html/ch16.html",
    },
    {
      title: "Facebook: 릴리스 브랜치에서 master로",
      scenario:
        "웹 프런트엔드를 master에서 바로 내보내는 방식으로 옮겼습니다. 그전에는 master와 릴리스 브랜치 전략으로 하루 세 번 내보냈는데, 한 주 푸시가 diff 10,000개에 이르기도 하자 수작업 조율을 지속할 수 없다고 봤습니다. 2017년 웹 운영 서버 100%가 master에서 배포한 코드를 돌렸습니다. 많은 변경은 Gatekeeper 뒤에 두고 문제가 생기면 끕니다.",
      sourceLabel: "Engineering at Meta: Rapid release at massive scale (2017)",
      sourceUrl: "https://engineering.fb.com/2017/08/31/web/rapid-release-at-massive-scale/",
    },
    {
      title: "DORA: 트렁크 기반 개발 역량",
      scenario:
        "세 가지 관행을 더 높은 성과와 연결합니다. 2016년과 2017년 DORA 데이터 분석에서 활성 브랜치 셋 이하, 하루 한 번 이상 트렁크 병합, 코드 동결과 통합 단계 없음을 따른 팀이 더 높은 전달 성과와 운영 성과를 냈습니다. 측정 항목으로 활성 브랜치 수, 동결 기간, 매일 합치는 브랜치 비율, 리뷰 승인 시간을 듭니다.",
      sourceLabel: "DORA: Trunk-based development",
      sourceUrl: "https://dora.dev/capabilities/trunk-based-development/",
    },
  ],
  alternatives: [
    {
      name: "지속적 통합",
      slug: "continuous-integration",
      reason:
        "짧은 브랜치를 자주 메인에 합쳐야 지속적 통합이 실제로 이루어집니다. Fowler는 사람들이 지속적 통합 대신 트렁크 기반 개발이라는 이름을 쓰기 시작했다고 적습니다.",
    },
    {
      name: "피처 플래그",
      slug: "feature-flag",
      reason:
        "미완성 기능을 플래그 뒤에 숨겨 짧은 브랜치를 메인에 바로 합칠 수 있게 합니다. 플래그는 기능을 내보낸 뒤 지워야 하는 코드이기도 합니다.",
    },
    {
      name: "깃 플로",
      slug: "gitflow",
      reason:
        "트렁크 기반 개발 대신 고를 수 있는 브랜치 전략입니다. 긴 develop과 릴리스 브랜치를 둘지, 짧은 브랜치로 메인에 바로 합칠지가 다릅니다. Fowler는 git-flow가 여러 버전을 운영하는 제품을 위해 설계되었고, 운영 버전이 하나인 웹 앱에는 필요 이상으로 복잡해지기 쉽다고 씁니다.",
    },
    {
      name: "GitHub flow",
      reason:
        "메인라인과 기능 브랜치만 남긴 단순한 흐름입니다. Fowler는 이 흐름이 운영 버전 하나와 잦은 통합을 전제로 하고, 운영 문제도 일반 기능처럼 고친다고 설명합니다.",
    },
  ],
};
