import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/property-based-testing.tsv
// 실행 기록: research/verify/property-based-testing (Node v24.21.0, fast-check 4.11.0,
// Go 1.26.0 testing/quick, rapid v1.3.0, Apple M4 Pro 한 대; evidence/verify/property-based-testing)
export const guide: PatternGuide = {
  origin:
    "Koen Claessen과 John Hughes가 ICFP 2000에 발표한 QuickCheck에서 시작했습니다. 프로그램이 지켜야 할 속성을 Haskell 함수로 적으면, 도구가 무작위 입력 100개로 확인하고 틀리면 반례를 보여 줍니다. 이후 Python의 Hypothesis, TypeScript의 fast-check, Go의 testing/quick과 rapid 같은 라이브러리가 같은 방식을 따릅니다.",
  whenToUse: [
    "입력과 출력 사이에 늘 성립하는 규칙을 말할 수 있을 때. 인코딩한 값을 디코딩하면 원래 값이 나오는 왕복, 나눈 몫의 합이 원래 금액이라는 불변식이 그런 규칙입니다. 이 항목의 기록에서 두 함수는 예시 테스트 10개를 모두 통과했고, 속성 테스트는 두 버그를 모두 찾았습니다.",
    "입력 공간이 커서 손으로 고른 예시로 덮을 수 없을 때. Hypothesis 문서는 설명한 범위에서 도구가 입력을 고르며, 생각하지 못한 경계 경우도 포함한다고 씁니다. 이 항목의 기록에서 버그는 같은 글자가 10개 이상 이어질 때만 드러났고, 예시는 9개까지만 확인했습니다.",
    "실패를 작은 입력으로 받아 원인을 보고 싶을 때. fast-check 문서는 반례를 찾으면 가능한 작게 줄이려 한다고 씁니다. 이 항목의 기록에서 91자 실패 입력이 6번의 축소 끝에 aaaaaaaaaa가 됐습니다.",
  ],
  whenNotToUse: [
    "버그가 있는 입력을 생성기가 거의 만들지 않을 때. QuickCheck 논문은 테스트 데이터의 분포가 실제 데이터를 따를 때 무작위 테스트가 가장 효과적이라고 씁니다. 이 항목의 기록에서 기본 문자열 생성기는 100개 시드 모두에서 버그를 놓쳤고, 같은 글자 묶음으로 만드는 생성기를 직접 짜야 했습니다.",
    "시드를 남기지 않아 실패를 다시 만들 수 없을 때. 시드를 고정하지 않은 5번의 실행은 시드가 모두 달랐고, size medium 생성기는 100개 시드 중 10개에서만 실패했습니다. 시드와 path를 기록하지 않으면 같은 테스트가 어떤 실행에서는 실패하고 어떤 실행에서는 통과합니다.",
    "코드 경로를 따라 깊이 들어가는 입력이 필요할 때. Go 퍼징은 커버리지를 따라 입력을 바꿉니다. 속성 테스트의 생성기는 코드를 보지 않고 정한 분포대로 입력을 만듭니다.",
  ],
  cases: [
    {
      title: "Go encoding/pem: Encode와 Decode의 왕복",
      scenario:
        "TestFuzz는 quick.Check로 무작위 PEM 블록을 인코딩한 뒤 디코딩해 원래와 같은지 확인합니다. 줄바꿈이나 앞뒤 공백, 콜론이 든 타입과 키처럼 PEM이 표현할 수 없는 입력은 건너뛰어 속성의 범위를 정합니다.",
      sourceLabel: "Go source: src/encoding/pem/pem_test.go (go1.26.0)",
      sourceUrl: "https://github.com/golang/go/blob/go1.26.0/src/encoding/pem/pem_test.go",
    },
    {
      title: "Go math/big: GCD가 돌려준 계수의 불변식",
      scenario:
        "checkGcd는 quick.Check로 무작위 바이트 입력 a, b를 만들고, GCD가 돌려준 x, y가 x*a + y*b = d를 만족하는지 확인합니다. 기대값을 미리 계산하지 않고 결과끼리의 관계만 검사합니다.",
      sourceLabel: "Go source: src/math/big/int_test.go (go1.26.0)",
      sourceUrl: "https://github.com/golang/go/blob/go1.26.0/src/math/big/int_test.go",
    },
    {
      title: "Go crypto/tls: 핸드셰이크 메시지의 marshal과 unmarshal",
      scenario:
        "TestMarshalUnmarshal은 quick.Value로 메시지 타입마다 무작위 메시지 100개(-short면 5개)를 만들어 marshal 후 unmarshal한 값이 같은지 확인합니다. 난수 원천의 시드는 time.Now().UnixNano()라 실행마다 다른 입력을 봅니다.",
      sourceLabel: "Go source: src/crypto/tls/handshake_messages_test.go (go1.26.0)",
      sourceUrl:
        "https://github.com/golang/go/blob/go1.26.0/src/crypto/tls/handshake_messages_test.go",
    },
  ],
  alternatives: [
    {
      name: "뮤테이션 테스트",
      slug: "mutation-testing",
      reason:
        "입력 대신 코드를 바꿔 테스트의 빈틈을 찾습니다. 코드에 뮤턴트를 넣고 테스트가 실패하는지 보며, 죽인 뮤턴트 비율이 높을수록 테스트가 효과적이라고 봅니다.",
    },
    {
      name: "퍼징",
      reason:
        "커버리지를 따라 입력을 바꾸며 실패를 찾습니다. Go는 1.18부터 표준 도구에서 지원하고, 실패한 입력을 testdata/fuzz에 써서 이후 go test가 다시 실행합니다.",
    },
    {
      name: "테스트 주도 개발",
      slug: "test-driven-development",
      reason:
        "다음 기능의 테스트를 먼저 쓰고 통과할 때까지 코드를 쓰는 방식이라, 테스트는 대개 예시 하나씩입니다. 속성 테스트는 그 예시들을 모든 입력에 대한 규칙으로 넓힙니다.",
    },
  ],
};
