import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/conways-law.tsv
// 실행 기록: research/verify/conways-law (모델, Go 1.26.0, hmarr/codeowners 1.2.1,
// Apple M4 Pro 한 대; evidence/verify/conways-law)
export const guide: PatternGuide = {
  origin:
    "Melvin Conway가 1968년 4월 Datamation에 실은 글 How Do Committees Invent?에서 나왔습니다. Martin Fowler에 따르면 Fred Brooks가 The Mythical Man-Month에서 이를 콘웨이의 법칙이라고 불렀습니다. Conway는 뒤에 자기 사이트에서 이 글의 논지를 시스템을 설계하는 조직은 소통 구조를 본뜬 설계를 만든다고 요약했습니다.",
  whenToUse: [
    "여러 팀이 한 시스템을 나눠 만들 때. Conway는 설계 조직을 소통의 필요에 따라 짜야 한다는 기준을 결론으로 내놓았습니다. 이 시뮬레이션에서 층으로 나눈 팀은 기능마다 평균 2.63개 팀이 필요했고, 도메인으로 나눈 팀은 1.203개였습니다.",
    "모듈이나 서비스 경계를 정할 때. Fowler는 여섯 도시에 흩어진 여섯 팀의 프로젝트를 맡은 아키텍트가 무엇이 될지는 몰라도 주요 하위 시스템이 여섯 개가 될 거라고 정한 예를 듭니다. 다른 시간대에서 만드는 구성 요소는 만든 사람들이 쉽게 이야기할 수 없으니 상호작용을 잘 정의하고 제한해야 한다고 씁니다.",
    "조직을 바꾸기 전에 시스템 구조가 어떻게 바뀔지 예상할 때. Fowler는 원하는 구조가 나오도록 팀 구조를 바꾸는 역 콘웨이 전략을 소개하고, 모듈 분해와 조직 분해를 기업이 존재하는 내내 함께 해야 한다고 씁니다.",
  ],
  whenNotToUse: [
    "한 팀이 시스템 전체를 만들 때. Fowler는 열두어 명은 깊고 비공식적으로 소통할 수 있어 모놀리스를 만들고, 그것으로 괜찮으며 작은 팀에서는 콘웨이의 법칙이 판단에 영향을 주지 않는다고 씁니다. 이 시뮬레이션에서 한 팀은 공개 인터페이스 0개로 같은 기능을 만들었습니다.",
    "조직도만 보고 시스템 구조를 예측할 때. Conway는 규약이 지휘 계통으로 소통을 제한하는 만큼만 소통 구조가 관리 구조를 닮는다고 썼습니다. 이 시뮬레이션에서 조직도를 그대로 두고 채팅 경로 하나를 더하자 우회가 13번에서 0번이 됐습니다.",
    "조직 개편만으로 기존 구조가 바뀌길 기대할 때. Fowler는 역 콘웨이 전략이 만능이 아니고, 경직된 기존 시스템에서는 개발자와 코드가 어긋나 마찰이 생긴다고 씁니다. 이 시뮬레이션에서 개편 뒤 팀 경계를 넘게 된 옛 의존 3개를 이후 기능 150개 중 24개가 지났습니다.",
    "인과가 증명된 법칙으로 받아들일 때. Conway 자신이 핵심 주장은 의미 있는 협상을 어떻게 정의하느냐에 따라 사소한 말일 수 있다고 주석을 달았습니다. MacCormack 등은 미러링이 조직 환경을 따라 설계가 진화한 결과일 수도, 설계자의 의도적 선택일 수도 있다고 쓰고, 표본이 짝 5개뿐이라는 한계를 밝힙니다.",
  ],
  cases: [
    {
      title: "Conway: 다섯 명은 5단계, 세 명은 3단계 컴파일러",
      scenario:
        "여덟 명이 COBOL과 ALGOL 컴파일러를 나눠 만들었습니다. Conway의 글에 나오는 계약 연구 조직의 예입니다. 다섯 명을 COBOL에, 세 명을 ALGOL에 배정했고, COBOL 컴파일러는 5단계로, ALGOL 컴파일러는 3단계로 실행됐습니다.",
      sourceLabel: "Melvin Conway, How Do Committees Invent? (Datamation, 1968)",
      sourceUrl: "https://www.melconway.com/Home/Committees_Paper.html",
    },
    {
      title: "MacCormack 등: Linux와 Solaris의 전파 비용",
      scenario:
        "짝 5개 모두에서 오픈소스 쪽 제품이 더 모듈화되어 있었습니다. 같은 기능의 제품을 상용 회사와 오픈소스 커뮤니티가 하나씩 만든 짝입니다. 파일 하나를 바꿀 때 영향받을 수 있는 파일의 비율은 Linux가 약 7%, Solaris가 22% 넘게 나왔고, 짝 사이 차이는 최대 8배였습니다.",
      sourceLabel:
        "MacCormack, Rusnak and Baldwin, Exploring the Duality between Product and Organizational Architectures (HBS 08-039)",
      sourceUrl:
        "https://www.hbs.edu/ris/Publication%20Files/08-039_1861e507-1dc1-4602-85b8-90d71559d85b.pdf",
    },
    {
      title: "Martin Fowler: 여섯 도시의 여섯 팀, 하위 시스템 여섯 개",
      scenario:
        "아키텍트가 첫 결정으로 주요 하위 시스템을 여섯 개로 정했습니다. 여섯 도시에 흩어진 여섯 팀의 프로젝트였습니다. 무엇이 될지는 몰랐지만, 위치가 사람 사이 소통에 주는 영향을 처음부터 설계에 반영했습니다.",
      sourceLabel: "Martin Fowler, Conway's Law (2022)",
      sourceUrl: "https://martinfowler.com/bliki/ConwaysLaw.html",
    },
  ],
  alternatives: [
    {
      name: "마이크로서비스",
      slug: "microservices",
      reason:
        "함께 씁니다. Fowler는 마이크로서비스를 무엇보다 개발 조직을 짜는 도구로 보고, 역 콘웨이 전략이 마이크로서비스에서 자주 이야기된다고 씁니다. 필요한 기술을 다 갖춘 비즈니스 역량 중심의 오래가는 작은 팀이 독립적으로 배포하는 서비스를 만드는 방식입니다.",
    },
    {
      name: "바운디드 컨텍스트",
      slug: "bounded-context",
      reason:
        "함께 씁니다. Fowler는 도메인 주도 설계에서 바운디드 컨텍스트를 찾는 일이 조직 구조를 정하는 데 쓰인다고 씁니다. 각 컨텍스트에는 그 안에서 일하는 사람들이 정의하고 이해하는 고유한 언어가 있습니다.",
    },
    {
      name: "계층형 아키텍처",
      slug: "layered-architecture",
      reason:
        "비교됩니다. Fowler는 층으로 나눈 팀이 프레젠테이션, 도메인, 데이터 층 구조를 지배적으로 만든다고 씁니다. 이 시뮬레이션에서도 층 팀이 만든 시스템에는 화면이 DB를 직접 부르는 의존이 생기지 않았습니다.",
    },
  ],
};
