import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/hyrums-law.tsv
// 실행 기록: research/verify/hyrums-law (만든 예와 모델, Go 1.26.0, Apple M4 Pro 한 대;
// evidence/verify/hyrums-law)
export const guide: PatternGuide = {
  origin:
    "Google에서 핵심 C++ 라이브러리와 대규모 코드 변경 도구를 다룬 Hyrum Wright의 관찰입니다. 그는 아주 단순한 라이브러리 변경도 멀리 떨어진 시스템을 깨뜨리던 경험에서 나왔다고 적고, Titus Winters가 하이럼의 법칙이라고 이름 붙여 널리 알렸다고 씁니다. 그의 글은 사용이 충분하면 비공개 구현이란 없다는 관찰을 흔히 암묵적 인터페이스의 법칙이라고 부른다고 적습니다.",
  whenToUse: [
    "사용자가 많은 라이브러리나 API의 변경 위험을 따질 때. Software Engineering at Google은 변경의 난이도가 사용자가 그 관찰 가능한 동작을 얼마나 유용하게 여기는지에 달려 있다고 씁니다. 이 시뮬레이션에서 계약을 지킨 변경 다섯 개가 소비자 10개 중 5개를 깨뜨렸습니다.",
    "버전 번호를 정하거나 믿을 때. 같은 책은 패치 버전이 안전하다는 생각이 하이럼의 법칙과 정면으로 부딪히고, 변경 하나만 놓고는 깨지는지 아닌지 말할 수 없으며 어떻게 쓰이는지를 함께 봐야 한다고 씁니다.",
    "약속하지 않을 동작을 설계할 때. Go 1은 맵 순회 순서를 예측할 수 없게 정의해 순서에 기대는 코드가 일찍 깨지게 했습니다. 이 항목의 코드 예시는 순서를 약속하지 않는 결과를 매번 섞고, 오류의 id를 메시지가 아닌 필드로 줍니다.",
  ],
  whenNotToUse: [
    "변경을 막는 이유로만 쓸 때. Software Engineering at Google은 엔트로피가 줄지 않는다고 효율을 포기하지 않듯, 하이럼의 법칙이 적용된다고 계획과 완화를 포기할 이유는 없다고 씁니다. 바꾸는 가치와 사용자를 깨뜨리는 비용을 견줘야 한다고 적습니다.",
    "수명이 짧은 코드를 판단할 때. 같은 책은 짧게 쓰고 버릴 프로그램이 컨테이너 순회 순서에 기대는 것은 기술적 문제가 되지 않는다고 씁니다. 코드가 얼마나 오래 살지, 기대는 것이 바뀌지 않는다고 약속할 수 있는지가 기준입니다.",
    "무작위화로 의존을 없앴다고 볼 때. 같은 책은 해시 순회 순서를 무작위로 바꿔도 그것을 비효율적인 난수 생성기로 쓰는 코드가 생겨, 이제 무작위성을 없애면 그 사용자가 깨진다고 씁니다. 이 항목의 기록한 실행에서 Go 맵의 첫 키는 1000번 중 723번이 같은 키였고, 이 수는 실행마다 달라집니다.",
    "테스트가 문제를 해결해 준다고 기대할 때. Hyrum은 넓고 자동화된 테스트가 새 기대를 찾아낼 수는 있지만 줄이지는 못한다고 씁니다.",
  ],
  cases: [
    {
      title: "Go 1: 맵 순회 순서를 예측할 수 없게 정의",
      scenario:
        "Go 1 이전에는 맵을 도는 테스트가 기계마다 다르게 동작했습니다. 맵 순회 순서가 정의되지 않았고 하드웨어마다 달라, 한 기계에서 늘 통과하던 테스트가 다른 기계에서 깨질 수 있었습니다. Go 1은 같은 루프를 다시 돌아도 순서를 예측할 수 없다고 정의했고, 표준 저장소에서 순서에 기대던 몇 곳을 고쳤습니다.",
      sourceLabel: "Go 1 Release Notes: Iterating in maps",
      sourceUrl: "https://go.dev/doc/go1",
    },
    {
      title: "Go: 호환성을 깨는 변경마다 GODEBUG 설정",
      scenario:
        "HTTP/2를 켠 변경이 일부 프로그램을 깨뜨렸습니다. HTTP 클라이언트에서 HTTP/2를 켜자 HTTP/2 구현이 잘못된 서버에 연결하던 프로그램이 깨졌습니다. Go는 이런 변경마다 옛 동작으로 돌아가는 GODEBUG 설정을 두고, Go 1.21에서 panic(nil)을 런타임 오류로 바꿀 때도 panicnil 설정을 남겼습니다.",
      sourceLabel: "Go, Backwards Compatibility, and GODEBUG",
      sourceUrl: "https://go.dev/doc/godebug",
    },
    {
      title: "Google: 2006년 컴파일러 업그레이드",
      scenario:
        "Google은 약 5년 동안 컴파일러를 업데이트하지 않았습니다. 그사이 하이럼의 법칙 문제가 코드베이스에 쌓여 특정 컴파일러 버전에 대한 의존이 깊어졌습니다. 2006년 업그레이드는 그 암묵적 의존을 깨는 일이라 매우 고통스러웠습니다.",
      sourceLabel: "Software Engineering at Google, Chapter 1",
      sourceUrl: "https://abseil.io/resources/swe-book/html/ch01.html",
    },
  ],
  alternatives: [
    {
      name: "유의적 버전",
      slug: "semantic-versioning",
      reason:
        "함께 씁니다. Software Engineering at Google은 버전 번호를 유지보수자가 매긴 호환성 추정으로 보고, 하이럼의 법칙 때문에 이론상 안전한 패치도 실제로는 소비자를 깨뜨릴 수 있다고 씁니다.",
    },
    {
      name: "계약 테스트",
      slug: "contract-testing",
      reason:
        "함께 씁니다. Pact 문서는 소비자가 실제로 쓰는 통신 부분만 테스트된다는 점을 큰 장점으로 듭니다. 소비자를 하나하나 식별할 수 없는 공개 API에는 맞지 않는다고 적습니다.",
    },
    {
      name: "견고성 원칙",
      slug: "postels-law",
      reason:
        "함께 봅니다. 받을 때 너그러우면 그 너그러움에 기대는 구현이 생겨 나중에 엄격하게 바꾸기 어렵습니다. RFC 9413은 배포된 구현과의 상호 운용이 공식 명세를 넘어서는 사실상의 적합성 시험이 된다고 씁니다.",
    },
  ],
};
