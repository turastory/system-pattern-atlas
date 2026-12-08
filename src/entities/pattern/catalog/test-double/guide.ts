import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/test-double.tsv
// 실행 기록: research/verify/test-double (만든 예, Go 1.26.0, mockery v3.9.2,
// Apple M4 Pro 한 대; evidence/verify/test-double)
export const guide: PatternGuide = {
  origin:
    "Gerard Meszaros가 책 xUnit Test Patterns에서 만든 말입니다. Martin Fowler는 테스트를 위해 운영 객체를 바꿔 끼우는 모든 경우를 가리키는 총칭이며 스턴트 대역(stunt double)을 떠올리라고 설명하고, Meszaros가 나눈 더미, 페이크, 스텁, 스파이, 목 다섯 가지를 정리합니다.",
  whenToUse: [
    "실제 의존이 느리거나 결과가 매번 다를 때. Google Testing Blog는 실제 구현이 시작에 몇 분이 걸리거나, 테스트할 때 없을 수 있는 외부 머신과 통신할 때 페이크를 쓰라고 합니다. Software Engineering at Google은 실제 구현을 쓸 수 없으면 페이크가 대개 가장 좋은 선택이라고 적습니다.",
    "실제 구현으로 만들기 어려운 상태를 테스트할 때. Google Testing Blog는 테스트 대상 코드를 특정 상태에 두려고 특정 값을 돌려받아야 할 때 스텁을 쓴다고 설명합니다. 이 항목의 TypeScript 예제는 디스크가 가득 찬 오류를 스텁으로 돌려줍니다.",
    "상태로는 보이지 않는 호출을 확인해야 할 때. Google Testing Blog는 디스크 읽기가 한 번뿐인지처럼 다른 눈에 보이는 상태 변화나 반환값이 없을 때 목이 쓸모 있다고 설명합니다. Software Engineering at Google도 실제 구현이나 페이크를 쓸 수 없어 상태를 확인할 수 없을 때 상호작용 테스트를 쓰라고 합니다.",
  ],
  whenNotToUse: [
    "실제 구현을 테스트에서 쓸 수 있을 때. Software Engineering at Google은 테스트 대상의 의존으로 실제 구현을 첫 번째로 고르고, 사실적인 테스트가 시스템이 제대로 동작한다는 확신을 더 준다고 씁니다. Fowler는 고전적 TDD가 가능하면 실제 객체를 쓰고 실제 것을 쓰기 어려울 때만 대역을 쓴다고 설명합니다.",
    "목의 동작이 실제 구현과 같다고 보장할 수 없을 때. Google Testing Blog는 목에 동작을 정해 주면 테스트가 보장하는 것은 목이 실제 구현과 똑같이 동작할 때 코드가 돈다는 것뿐이고, 시간이 지나면 실제 구현이 목과 어긋나기 쉽다고 씁니다. 이 항목의 만든 예에서 저장소가 없는 계좌의 의미를 바꾸자 목 테스트 5개는 모두 통과했고, 실제 저장소 테스트는 2개 중 1개가 실패했습니다.",
    "호출 순서 같은 구현 세부를 검증하게 될 때. Fowler는 목 테스트가 메서드 구현에 더 묶여 있어 협력 객체를 부르는 방식을 바꾸면 대개 깨지고, 이 묶임이 리팩터링을 방해한다고 씁니다. 이 항목의 만든 예에서 동작은 같고 호출 순서만 바꾼 리팩터링에 목 테스트는 5개 중 3개가 실패했고, 페이크 테스트는 5개 모두 통과했습니다.",
    "테스트 하나가 목을 한두 개 넘게 쓰게 될 때. Google Testing Blog는 클래스를 한두 개 넘게 목으로 바꾸거나 목 하나가 메서드를 한두 개 넘게 정해 주면 목을 남용하는 신호라고 봅니다. 대신 테스트용으로 띄우는 밀폐된 로컬 서버나 인메모리 페이크를 권합니다.",
  ],
  cases: [
    {
      title: "Google: 목 프레임워크 남용에서 얻은 교훈",
      scenario:
        "Software Engineering at Google의 테스트 대역 장은 목 프레임워크를 남용하면 위험하다는 것을 어렵게 배웠다고 적습니다. 목에 기댄 테스트는 쓰기 쉬웠지만 유지에 계속 노력이 들면서 버그는 거의 찾지 못했다고 씁니다. API 소유자가 API를 바꾸려 하면 그 API가 코드베이스에서 수천에서 수만 번 목으로 바뀌어 있고, 그 목 다수가 API 계약을 어길 수 있다고도 적습니다. 지금은 실제 구현을 먼저, 다음으로 페이크를 쓰는 쪽을 권합니다.",
      sourceLabel: "Software Engineering at Google, Chapter 13: Test Doubles",
      sourceUrl: "https://abseil.io/resources/swe-book/html/ch13.html",
    },
    {
      title: "Google Testing Blog: 결제 처리기 테스트의 목 남용",
      scenario:
        "결제 처리기 테스트가 카드 서버, 트랜잭션 관리자, 결제 결과를 모두 목으로 바꾸고 각 호출의 답을 정한 뒤 pay 호출을 검증합니다. 글은 같은 테스트를 실제 카드 서버로 쓰면 결제한 금액만 확인하면 되어 더 단순하고 쓸모 있다고 보이고, 실제 서버를 쓸 수 없으면 밀폐된 로컬 서버나 인메모리 페이크를 쓰라고 권합니다.",
      sourceLabel: "Google Testing Blog, Testing on the Toilet: Don't Overuse Mocks (2013)",
      sourceUrl: "https://testing.googleblog.com/2013/05/testing-on-toilet-dont-overuse-mocks.html",
    },
    {
      title: "Go 표준 라이브러리: 페이크와 실제 파일 시스템에 같은 TestFS",
      scenario:
        "testing/fstest의 MapFS는 테스트용 인메모리 파일 시스템이고, TestFS는 파일 시스템 구현의 모든 파일을 열어 제대로 동작하는지 확인합니다. Go 1.26.0 소스에서 mapfs_test.go는 MapFS에, os_test.go는 실제 디렉터리를 여는 os.DirFS에 TestFS를 돌립니다.",
      sourceLabel: "Go, package testing/fstest",
      sourceUrl: "https://pkg.go.dev/testing/fstest",
    },
  ],
  alternatives: [
    {
      name: "의존성 주입",
      slug: "dependency-injection",
      reason:
        "함께 씁니다. Software Engineering at Google은 테스트 대역을 쓸 수 있게 하는 이음새(seam)가 필요하고, 의존성 주입이 이음새를 만드는 흔한 기법이라고 설명합니다.",
    },
    {
      name: "헥사고날 아키텍처",
      slug: "hexagonal-architecture",
      reason:
        "함께 씁니다. Cockburn은 애플리케이션을 실제 장치와 DB 없이 개발하고 테스트하는 것을 의도로 들고, 실제 DB가 없어도 되는 메모리 속 목 DB 어댑터를 예로 듭니다.",
    },
    {
      name: "계약 테스트",
      slug: "contract-testing",
      reason:
        "함께 씁니다. Software Engineering at Google은 페이크가 실제 구현과 같게 동작하는지 같은 계약 테스트를 실제 구현과 페이크 양쪽에 돌려 확인하라고 합니다.",
    },
  ],
};
