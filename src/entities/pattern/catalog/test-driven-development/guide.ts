import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/test-driven-development.tsv
// 실행 기록: research/verify/test-driven-development (만든 예, Vitest 5.1.1와 v8 커버리지,
// Node 24, Apple M4 Pro 한 대; evidence/verify/test-driven-development)
export const guide: PatternGuide = {
  origin:
    "Martin Fowler는 Kent Beck이 1990년대 후반 익스트림 프로그래밍의 일부로 TDD를 발전시켰다고 적습니다. 세 단계는 흔히 Red - Green - Refactor로 요약됩니다. 빨강은 실패한 테스트, 초록은 통과한 테스트를 뜻하고, 마지막 단계에서 구조를 정리합니다.",
  whenToUse: [
    "나중에 구조를 바꿀 코드를 지금 쓸 때. Fowler는 TDD의 가장 뚜렷한 이득으로 자체 테스트 코드를 듭니다. 이 항목의 만든 예에서 볼링 점수 계산을 다시 쓴 첫 시도는 퍼펙트 게임을 300 대신 190으로 셌고, 동작 테스트 7개 가운데 그 하나가 실패해 커밋 단계에서 드러났습니다.",
    "동작을 어떻게 부를지 아직 정하지 못했을 때. Beck은 테스트를 쓰면서 주로 인터페이스를 정하고, 구현 설계는 리팩터링 단계에서 정한다고 설명합니다. 테스트가 처음 쓰는 사용자 역할을 합니다.",
    "결함이 비싼 코드를 오래 유지할 때. Nagappan 등의 2008년 연구에서 TDD를 쓴 Microsoft 세 팀은 비슷한 팀보다 출시 전 결함 밀도가 60에서 90%, IBM 팀은 40% 낮았습니다. 관리자들은 개발 시간이 15에서 35% 늘었다고 추정했습니다.",
  ],
  whenNotToUse: [
    "테스트를 구현 세부에 묶어 쓸 때. Software Engineering at Google은 순수한 리팩터링에서 테스트가 바뀌지 않아야 한다고 씁니다. 이 항목의 기록에서 테스트하려고 export한 헬퍼 함수의 테스트 2개는, 동작 테스트가 모두 통과한 리팩터링에서 함수가 사라져 실패했고 지워야 했습니다.",
    "격리를 위해 목과 간접 계층을 늘려야만 테스트가 써질 때. 2014년 Is TDD Dead? 대화에서 David Heinemeier Hansson은 목을 많이 쓰는 TDD가 격리된 단위 테스트를 위해 설계를 해친다고 비판했습니다. Beck은 목을 거의 쓰지 않고, 목을 쓰는 사람들이 리팩터링을 어려워한다고 걱정했습니다.",
    "커버리지 수치를 목표로 삼을 때. Fowler는 커버리지가 테스트하지 않은 부분을 찾는 데는 쓸모 있지만 테스트의 질을 말하는 수치로는 쓸모가 적고, 100%는 수치를 맞추려 쓴 테스트의 냄새라고 봅니다. 이 항목의 기록에서 분기 14개를 모두 지난 테스트에도 손으로 만든 변이 8개 중 2개가 살아남았고, 그중 굴림 상한을 바꾼 변이는 테스트가 없는 빈틈이었습니다.",
    "일정이 결함보다 급할 때. Nagappan 등의 연구에서 관리자들은 TDD 때문에 개발 시간이 15에서 35% 늘었다고 추정했습니다. 이 항목의 기록은 한 사람이 카타를 한 번 친 것이라 시간 비용을 재지 않았습니다.",
  ],
  cases: [
    {
      title: "Microsoft와 IBM: TDD를 쓴 네 산업 팀",
      scenario:
        "Nagappan 등은 TDD를 쓴 Windows, MSN, Visual Studio의 Microsoft 세 팀을 같은 상위 관리자 아래의 TDD를 쓰지 않은 팀과, IBM의 디바이스 드라이버 팀을 같은 그룹의 이전 제품과 비교했습니다. 출시 전 결함 밀도는 Microsoft 팀에서 60에서 90%, IBM 팀에서 40% 낮았습니다. 관리자들은 TDD 때문에 개발 시간이 15에서 35% 늘었다고 추정했고, 팀들은 줄어든 유지 보수 비용이 이를 메운다고 봤습니다.",
      sourceLabel:
        "Nagappan, Maximilien, Bhat, Williams: Realizing quality improvement through test driven development (Empirical Software Engineering, 2008)",
      sourceUrl:
        "https://www.microsoft.com/en-us/research/wp-content/uploads/2009/10/Realizing-Quality-Improvement-Through-Test-Driven-Development-Results-and-Experiences-of-Four-Industrial-Teams-nagappan_tdd.pdf",
    },
    {
      title: "Is TDD Dead?: Beck, Fowler, Heinemeier Hansson의 대화",
      scenario:
        "2014년 다섯 번의 대화에서 Heinemeier Hansson은 목을 많이 쓰는 TDD가 지나친 간접 계층으로 설계를 해친다고 주장했습니다. Beck은 같은 것을 여러 방법으로 테스트하면 결합이고 결합에는 비용이 든다고 답했습니다. Fowler는 자체 테스트 코드와 TDD를 구분하고, 세 사람 모두 자체 테스트 코드를 높이 친다고 정리했습니다.",
      sourceLabel: "Martin Fowler: Is TDD Dead? (2014)",
      sourceUrl: "https://martinfowler.com/articles/is-tdd-dead/",
    },
    {
      title: "Google: 바뀌지 않는 테스트를 목표로",
      scenario:
        "Software Engineering at Google의 단위 테스트 장은 이상적인 테스트가 요구 사항이 바뀌지 않는 한 고칠 필요가 없다고 씁니다. 순수한 리팩터링, 새 기능, 버그 수정에서는 기존 테스트가 바뀌지 않아야 하고, 동작이 바뀔 때만 테스트를 고칩니다. 이를 위해 공개 API로 테스트하고 상호작용보다 상태를 확인하라고 권합니다.",
      sourceLabel: "Software Engineering at Google, Chapter 12: Unit Testing",
      sourceUrl: "https://abseil.io/resources/swe-book/html/ch12.html",
    },
  ],
  alternatives: [
    {
      name: "YAGNI",
      slug: "yagni",
      reason:
        "함께 씁니다. TDD는 테스트가 통과할 때까지만 기능 코드를 쓰므로 미리 만드는 기능이 줄어듭니다. Fowler는 자체 테스트 코드와 지속적 전달이 없으면 YAGNI가 이로운 실천에서 저주로 바뀐다고 씁니다.",
    },
    {
      name: "지속적 통합",
      slug: "continuous-integration",
      reason:
        "함께 씁니다. Fowler는 자체 테스트 코드를 지속적 통합의 필수 전제로 꼽습니다. TDD는 그런 테스트를 얻는 방법 중 하나입니다.",
    },
    {
      name: "테스트 대역",
      slug: "test-double",
      reason:
        "비교됩니다. 목과 스텁으로 의존을 바꿔 끼우면 단위를 격리할 수 있지만, Software Engineering at Google은 상호작용 테스트가 문제가 되는 가장 흔한 이유로 목 프레임워크에 지나치게 기대는 것을 듭니다.",
    },
  ],
};
