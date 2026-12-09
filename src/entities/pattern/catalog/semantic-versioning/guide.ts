import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/semantic-versioning.tsv
// 실행 기록: research/verify/semantic-versioning (만든 예, npm 11.19.0, Node v24.21.0, Go 1.26.0,
// Apple M4 Pro 한 대; evidence/verify/semantic-versioning)
export const guide: PatternGuide = {
  origin:
    "Semantic Versioning 2.0.0 명세(semver.org)는 Tom Preston-Werner가 처음 썼습니다. 의존성이 많은 시스템에서 범위를 너무 좁히면 버전 잠김(version lock), 너무 넓히면 버전 난잡(version promiscuity)에 빠지는 의존성 지옥을 풀려고, 버전 번호가 공개 API의 바뀐 방식을 알리게 합니다.",
  whenToUse: [
    "다른 사람이 의존하는 라이브러리나 API를 공개할 때. semver.org는 1.0.0이 공개 API를 정의하고, 그 뒤 번호는 이 API가 어떻게 바뀌는지에 따라 올라간다고 정합니다. 호환되지 않는 변경은 MAJOR, 호환되는 기능 추가는 MINOR, 호환되는 버그 수정은 PATCH입니다.",
    "소비자가 버그 수정과 기능을 자동으로 받게 하고 싶을 때. npm은 의존성을 기본으로 ^ 범위로 저장하고, ^1.2.0은 1.2.0 이상 2.0.0 미만을 받습니다. 이 항목의 로컬 실행에서 ^1.2.0은 1.3.1을 설치했고 소비자 코드는 통과했습니다.",
    "깨지는 변경을 내야 할 때. 주 버전을 올리면 기존 범위 밖에 놓입니다. 이 항목의 로컬 실행에서 2.0.0으로 낸 변경은 ^1.2.0에 들어오지 않았고, Go에서는 example.com/money/v2라는 다른 모듈 경로가 됐습니다.",
  ],
  whenNotToUse: [
    "번호만 믿고 업데이트를 검증하지 않을 때. Software Engineering at Google은 버전 번호를 작성자가 매긴 위험의 손실 압축 추정으로 보고, 하이럼의 법칙을 들어 이론상 안전하지만 실제로는 소비자를 깨뜨리는 변경도 있다고 씁니다. 이 항목의 로컬 실행에서 1.4.0으로 잘못 낸 깨지는 변경은 ^1.2.0 범위로 그대로 설치돼 소비자가 실패했습니다.",
    "공개 API가 아직 자리 잡지 않은 초기 개발일 때. semver.org는 0.y.z를 초기 개발용으로 두고, 이때는 무엇이든 바뀔 수 있다고 정합니다. Go 모듈도 v0에는 호환 보장이 없다고 적습니다. 이 항목의 로컬 실행에서 npm의 ^0.2.0은 0.3.0으로 넘어가지 않고 0.2.1에 멈췄습니다.",
    "모든 코드를 한 저장소에서 함께 바꾸는 조직일 때. Software Engineering at Google은 하나의 저장소와 소스 관리 정책으로 의존성을 다루는 것이 Google의 방식이라고 씁니다. Google의 일부 엔지니어가 모든 것의 현재 버전에 의존하는 Live at Head 모델을 밀고 있지만, 이 모델은 큰 규모에서 대체로 검증되지 않았다고 인정합니다.",
  ],
  cases: [
    {
      title: "Go 모듈: v2부터 모듈 경로에 주 버전",
      scenario:
        "Go는 v2부터 모듈 경로 끝에 주 버전을 붙이게 합니다. Go 블로그는 gax-go의 v2가 github.com/googleapis/gax-go/v2라는 이름을 쓰고, v2 모듈은 v0/v1과 다른 모듈이라 한 빌드 안에 함께 있을 수 있다고 설명합니다. 깨지는 변경은 이득이 비용보다 큰지 신중히 따진 뒤에만 하라고 권합니다.",
      sourceLabel: "Go blog, Go Modules: v2 and Beyond (2019)",
      sourceUrl: "https://go.dev/blog/v2-go-modules",
    },
    {
      title: "npm: 의존성을 캐럿 범위로 저장",
      scenario:
        "npm의 save-prefix 설정 기본값은 ^이고, npm install로 저장한 의존성은 캐럿 범위가 됩니다. node-semver는 캐럿 범위가 가장 왼쪽의 0이 아닌 자리를 바꾸지 않는 변경을 허용한다고 정의합니다. npm ci는 잠금 파일대로만 설치하고 잠금 파일을 쓰지 않습니다.",
      sourceLabel: "npm Docs, config: save-prefix",
      sourceUrl: "https://docs.npmjs.com/cli/v11/using-npm/config#save-prefix",
    },
    {
      title: "Google: 버전 번호는 손실 압축된 추정",
      scenario:
        "Software Engineering at Google 21장은 SemVer와 패키지 관리자의 SAT 풀이가 작성자의 추정을 절대적인 규칙처럼 다룬다고 지적합니다. SemVer가 필요 없는 충돌로 너무 묶기도 하고 안전하지 않은 변경을 안전하다고 약속하기도 한다고 보고, Go의 최소 버전 선택을 함께 테스트됐을 것으로 짐작되는 버전에 가장 가깝게 고르는 방식으로 소개합니다.",
      sourceLabel: "Software Engineering at Google, Chapter 21: Dependency Management",
      sourceUrl: "https://abseil.io/resources/swe-book/html/ch21.html",
    },
  ],
  alternatives: [
    {
      name: "확장 후 축소",
      slug: "expand-contract",
      reason:
        "함께 씁니다. 하위 호환되지 않는 변경을 확장, 이전, 축소 세 단계로 나눠 기존 소비자가 옛 형식을 계속 쓰게 합니다. 이 항목의 로컬 실행에서 format과 formatAmount를 함께 둔 1.5.0은 MINOR로 나갔고 ^1.2.0 소비자가 통과했습니다.",
    },
    {
      name: "계약 테스트",
      slug: "contract-testing",
      reason:
        "함께 씁니다. 버전 번호는 작성자의 추정이고, 계약 테스트는 소비자가 실제로 쓰는 요청과 응답이 새 버전에서도 맞는지 검사합니다.",
    },
    {
      name: "하이럼의 법칙",
      slug: "hyrums-law",
      reason:
        "함께 봅니다. 사용자가 충분히 많으면 관찰 가능한 모든 동작에 누군가 의존하므로, PATCH나 MINOR로 낸 변경도 소비자를 깨뜨릴 수 있습니다.",
    },
  ],
};
