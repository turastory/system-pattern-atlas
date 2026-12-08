import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/yagni.tsv
// 실행 기록: research/verify/yagni (만든 예, Go 1.26.0, deadcode v0.40.0, actionlint 1.7.7,
// Apple M4 Pro 한 대; evidence/verify/yagni)
export const guide: PatternGuide = {
  origin:
    "익스트림 프로그래밍(XP)의 말로, You Aren't Gonna Need It의 줄임말입니다. Martin Fowler는 C3 프로젝트에서 Chet Hendrickson이 곧 필요할 기능을 가져올 때마다 Kent Beck이 필요 없을 거라고 답한 대화에서 나왔다고 적고, XP의 단순한 설계(Simple Design) 실천을 가리키는 말이라고 설명합니다.",
  whenToUse: [
    "기능이 실제로 쓰일지 아직 모를 때. Kohavi 등은 Microsoft에서 지표 개선을 노린 아이디어 가운데 약 1/3만 그 지표를 개선했다고 보고합니다. Fowler는 이를 근거로 필요 없는 추정 기능을 만들 확률을 적어도 2/3로 봅니다.",
    "유연성을 위해 요소를 더하고 싶을 때. Fowler가 정리한 Kent Beck의 단순한 설계 규칙은 마지막 규칙으로 요소를 가장 적게 두라고 하고, 미래 요구에 대비해 더한 요소가 대개 오히려 시스템을 고치기 어렵게 만들었다고 설명합니다. 이 항목의 만든 예에서 플러그인 구조는 코드 94줄과 테스트 80줄을 더 들고 있었고, 실제로 온 변경에서 고친 코드 파일의 기존 줄이 46줄 대신 107줄이었습니다.",
    "필드나 메서드 하나를 미리 더하고 싶을 때. Ron Jeffries는 getter가 필요하면 쓰되 필요할 것 같다는 이유로 setter를 쓰지 말라고 합니다. Fowler도 작은 YAGNI 결정이 쌓이면 코드베이스의 복잡도가 크게 줄고 급한 기능이 빨리 나간다고 씁니다.",
  ],
  whenNotToUse: [
    "자체 테스트 코드와 리팩터링 없이 따를 때. Fowler는 YAGNI가 코드가 바꾸기 쉬울 때만 쓸 만한 전략이라고 씁니다. 자체 테스트 코드와 지속적 전달이 없으면 YAGNI는 이로운 실천에서 저주로 바뀐다고 적습니다.",
    "코드를 고치기 쉽게 만드는 일까지 미룰 때. Fowler는 리팩터링에 드는 노력은 YAGNI 위반이 아니고, YAGNI가 코드베이스의 건강을 소홀히 할 핑계가 아니라고 씁니다. 복잡도를 늘리지 않는 미래 대비, 예를 들어 오류 메시지를 리터럴 대신 조회 테이블에 두는 일에는 YAGNI를 들 이유가 없다고 봅니다.",
    "프레임워크처럼 남이 쓸 기능을 만들 때. Refactoring.Guru는 프레임워크에서는 프레임워크 자신이 쓰지 않는 기능을 만드는 것이 타당하다며 추측성 일반화의 예외로 둡니다.",
    "나중에 바꾸는 비용이 지금보다 훨씬 커지는 결정일 때. Fowler는 YAGNI를 따랐다가 더 일찍 바꿨으면 훨씬 쌌을 비싼 변경을 맞는 때가 있다고 인정합니다. 그런 경우는 미리 알아보기 어렵고, 그는 드물며 그 비용보다 YAGNI가 맞은 때의 이득이 크다고 봅니다.",
  ],
  cases: [
    {
      title: "Microsoft 실험 플랫폼: 아이디어의 약 1/3만 지표를 개선",
      scenario:
        "Kohavi 등은 Microsoft에서 통제 실험으로 평가한 아이디어 가운데 약 1/3만 노린 지표를 개선했고, 약 1/3은 변화가 없었고, 약 1/3은 지표를 해쳤다고 보고합니다. Office Online은 평가 방식을 예/아니요에서 별 5개로 바꾼 뒤 응답의 80% 넘게 잃었고, 이를 알아채고 분석해 그 버전을 교체하는 데 8개월이 걸렸습니다.",
      sourceLabel: "Kohavi et al., Online Experimentation at Microsoft (2009)",
      sourceUrl: "https://ai.stanford.edu/~ronnyk/ExPThinkWeek2009Public.pdf",
    },
    {
      title: "XProgramming: 필요할 거라는 충동을 매번 참기",
      scenario:
        "Ron Jeffries는 1998년 글에서 클래스를 만들다 필요할 거라는 말이 나오면 그 충동을 매번 참으라고 씁니다. 결국 필요 없으면 구현한 시간, 다른 사람이 읽는 시간, 코드가 차지하는 공간이 모두 낭비라는 이유입니다.",
      sourceLabel: "Ron Jeffries, You're NOT gonna need it! (1998)",
      sourceUrl: "https://ronjeffries.com/xprog/articles/practices/pracnotneed/",
    },
    {
      title: "Martin Fowler: 정규식 그룹 강조를 필요할 때까지 미루기",
      scenario:
        "Fowler는 코드 한 줄의 일부를 정규식으로 골라 강조하는 코드를 쓰면서, 강조할 부분보다 넓게 맞춰야 하는 경우를 그룹으로 처리할 방법을 알면서도 구현하지 않았습니다. 그런 정규식이 아직 필요하지 않았기 때문이고, 같은 이유로 쓸 준비가 될 때까지 필드나 메서드를 더하지 않는다고 적습니다.",
      sourceLabel: "Martin Fowler, Yagni (2015)",
      sourceUrl: "https://martinfowler.com/bliki/Yagni.html",
    },
  ],
  alternatives: [
    {
      name: "전략",
      slug: "strategy",
      reason:
        "비교됩니다. 이 항목의 만든 예에서 plugin 상태가 둔 Exporter는 형식마다 구현을 바꿔 끼우는 전략 모양이었고, 구현은 CSV 하나였습니다.",
    },
    {
      name: "SOLID 원칙",
      slug: "solid",
      reason:
        "비교됩니다. 확장 지점을 미리 열어 두는 설계와 부딪힐 수 있습니다. Fowler는 모든 추상화를 버리라는 뜻은 아니지만, 지금 요구의 코드를 이해하기 어렵게 만드는 추상화는 유죄로 추정한다고 씁니다.",
    },
    {
      name: "테스트 주도 개발",
      slug: "test-driven-development",
      reason:
        "함께 씁니다. Fowler는 TDD에서 테스트가 통과할 때까지만 기능 코드를 쓰고 그 뒤 리팩터링한다고 설명하고, 자체 테스트 코드가 없으면 YAGNI가 이로운 실천에서 저주로 바뀐다고 씁니다.",
    },
  ],
};
