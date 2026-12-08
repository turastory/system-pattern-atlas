import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/mutation-testing.tsv
// 실행 기록: research/verify/mutation-testing (만든 예, StrykerJS 10.1.1, vitest 5.1.2,
// Apple M4 Pro 한 대; evidence/verify/mutation-testing)
export const guide: PatternGuide = {
  origin:
    "Stryker 문서는 뮤테이션 테스트를 코드에 변경을 넣은 뒤 단위 테스트를 돌리는 기법으로 설명합니다. 테스트가 실패하면 그 뮤턴트는 죽고(killed), 통과하면 살아남습니다(survived). PIT 문서도 결함을 코드에 자동으로 심고 테스트를 돌린다고 설명하고, 전통적인 커버리지는 테스트가 어떤 코드를 실행했는지만 잰다고 적습니다.",
  whenToUse: [
    "커버리지는 높은데 테스트가 결과를 확인하는지 모를 때. Google의 Petrović와 Ivanković는 문장이 실행되더라도 그 결과를 어서션하지 않는 경우가 많아 커버리지만으로는 오해할 수 있다고 씁니다. 이 항목의 만든 예에서 줄 커버리지 100%인 테스트가 뮤턴트 29개 중 9개를 살려 두었습니다.",
    "경계값과 연산자를 테스트가 지키는지 확인하고 싶을 때. Stryker의 EqualityOperator는 >=를 >로, <를 <=로 바꾸는 식으로 경계를 한 칸씩 옮깁니다. 이 항목의 기록에서 살아남은 뮤턴트 9개 가운데 4개가 이런 경계 변이였고, 경계 양쪽 값을 넣은 테스트를 더하자 3개가 죽었습니다. 남은 1개는 동치 뮤턴트였습니다.",
    "리뷰 중인 변경의 테스트 빈틈을 바로 보여 주고 싶을 때. Google은 변경된 줄 가운데 커버되고 의미 없는(arid) 줄이 아닌 곳만 변이하고, 줄마다 뮤턴트를 하나만 만들어 코드 리뷰에 살아남은 뮤턴트를 띄웁니다. StrykerJS도 이전 결과를 재사용하는 증분 모드를 제공합니다.",
  ],
  whenNotToUse: [
    "점수 100%를 목표로 둘 때. 원래 코드와 의미가 같은 동치 뮤턴트는 어떤 테스트로도 죽일 수 없고, Google 논문은 동치 여부를 판정하는 문제가 결정 불가능하다고 적습니다. Stryker는 disable 주석으로 그런 뮤턴트를 ignored로 표시하게 하고, ignored는 점수에 들어가지 않습니다.",
    "살아남은 뮤턴트를 모두 테스트로 막으려 할 때. Google의 2021년 논문은 개발자들이 처음에 보고된 뮤턴트의 85%를 비생산적이라고 분류했다고 적습니다. 컬렉션 초기 용량을 바꾼 뮤턴트처럼 죽일 수는 있어도 그 테스트가 구현을 고정하는 깨지기 쉬운 테스트가 되는 경우입니다.",
    "큰 코드베이스 전체를 매번 변이할 때. 두 Google 논문은 전통적인 뮤테이션 분석이 계산 비용 때문에 쓰기 어렵다고 보고, 변경된 줄만 변이하는 방식으로 이를 풀었습니다. 이 항목의 작은 예에서도 Stryker 실행은 같은 테스트를 한 번 돌리는 vitest보다 몇 배 오래 걸렸습니다.",
  ],
  cases: [
    {
      title: "Google: 코드 리뷰에 살아남은 뮤턴트 띄우기",
      scenario:
        "Google은 리뷰 중인 diff에서 커버되고 arid가 아닌 줄만, 줄마다 뮤턴트 하나씩 만들어 살아남은 것을 리뷰 화면에 결과로 띄웁니다. 2018년 논문은 6,000명의 엔지니어가 쓰고, 7만 개 넘는 diff에서 뮤턴트 110만 개를 시험해 실행할 만한 결과 15만 개를 띄웠으며, 개발자 피드백으로 유용하다는 응답이 20%에서 80%로 올랐다고 보고합니다.",
      sourceLabel: "Petrović and Ivanković, State of Mutation Testing at Google (ICSE-SEIP 2018)",
      sourceUrl: "https://research.google/pubs/state-of-mutation-testing-at-google/",
    },
    {
      title: "Google: 비생산적 뮤턴트를 걸러 생산적 비율 높이기",
      scenario:
        "2021년 논문은 개발자들이 처음 보고된 뮤턴트의 85%를 비생산적이라고 분류했다고 적습니다. 6년 동안 2만 명 넘는 개발자의 피드백으로 만든 억제 규칙이 생산적인 뮤턴트 비율을 15%에서 89%로 올렸고, 이 방식은 1,000개 넘는 프로젝트의 2만 4천 명 넘는 개발자가 씁니다.",
      sourceLabel: "Petrović et al., Practical Mutation Testing at Scale (arXiv 2102.11378, 2021)",
      sourceUrl: "https://arxiv.org/abs/2102.11378",
    },
  ],
  alternatives: [
    {
      name: "속성 기반 테스트",
      slug: "property-based-testing",
      reason:
        "비교됩니다. 둘 다 예시 테스트의 빈틈을 찾지만, 뮤테이션 테스트는 코드를 변형하고 속성 기반 테스트는 입력을 생성합니다.",
    },
    {
      name: "지속적 통합",
      slug: "continuous-integration",
      reason:
        "함께 씁니다. Stryker의 thresholds.break보다 점수가 낮으면 Stryker가 종료 코드 1로 끝나 빌드를 실패시킵니다. 이 항목의 기록에서 break 75에 약한 테스트(68.97)는 실패했고 보강한 테스트(96.55)는 통과했습니다.",
    },
  ],
};
