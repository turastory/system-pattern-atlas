import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/strategy.tsv
// 실행 기록: research/verify/strategy (Go 1.26.0, grpc-go 1.83.2, Apple M4 Pro 한 대;
// evidence/verify/strategy)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns가 행동 패턴의 하나로 정리했고, 다른 이름은 Policy입니다. 의도는 알고리즘군을 정의하고 각각을 캡슐화해 서로 바꿔 쓸 수 있게 하는 것이고, 전략은 알고리즘을 그것을 쓰는 클라이언트와 따로 바꿀 수 있게 합니다.",
  whenToUse: [
    "같은 조건문이 여러 연산에 반복될 때. GoF는 한 클래스가 여러 동작을 정의하고 그것이 연산마다 조건문으로 나타나면, 관련 분기를 각자의 전략 클래스로 옮기라고 합니다. 이 항목의 기록에서 백오프 정책 이름을 switch로 나누는 함수가 3개였고, exponential 정책을 더하자 기존 파일 7개(코드 4개, 테스트 3개)가 바뀌었습니다. 전략으로 나눈 쪽은 기존 파일 1개가 바뀌고 새 파일 2개가 생겼습니다.",
    "같은 일을 하는 알고리즘을 실행 중에 골라야 할 때. GoF는 관련 클래스가 동작만 다를 때와 시간과 공간을 다르게 맞바꾸는 알고리즘 변형이 필요할 때를 적용 조건으로 듭니다. AWS SDK는 retry_mode 설정으로 재시도 전략을 고르고, gRPC는 서비스 설정에 적힌 이름으로 부하 분산 정책을 고릅니다.",
    "알고리즘 전용 데이터를 클라이언트에 감추고 싶을 때. GoF는 알고리즘에만 필요한 복잡한 자료 구조를 드러내지 않으려고 전략을 쓰라고 합니다. 이 항목의 예시에서 재시도 루프는 Delay만 부르고 base, step, factor는 정책 타입 안에 둡니다.",
  ],
  whenNotToUse: [
    "변형이 하나뿐이거나 클라이언트가 차이를 알 필요가 없을 때. GoF는 클라이언트가 전략의 차이를 알아야 고를 수 있다는 점을 단점으로 들고, 동작의 변형이 클라이언트에게 의미가 있을 때만 쓰라고 합니다.",
    "알고리즘이 함수 몇 줄이라 타입이 짐이 될 때. GoF는 전략이 객체 수를 늘린다고 적습니다. 이 항목의 기록에서 exponential을 더한 변경은 전략 쪽이 56줄, switch 쪽이 24줄이었습니다. Go의 sort.Sort 문서는 많은 경우 더 새 함수인 slices.SortFunc가 쓰기 편하고 더 빠르다고 적습니다. 함수 하나로 충분하면 함수 값을 전략으로 넘깁니다.",
    "전략마다 필요한 데이터가 크게 다를 때. GoF는 전략 인터페이스를 모든 구체 전략이 공유하므로 단순한 전략은 넘겨받은 정보를 쓰지 않을 수 있고, 컨텍스트가 쓰이지 않을 매개변수를 만들 때가 있다고 적습니다. 그 비용이 문제라면 전략과 컨텍스트를 더 단단히 묶어야 합니다.",
  ],
  cases: [
    {
      title: "Go sort와 slices: 정렬 순서를 인터페이스나 함수로 받기",
      scenario:
        "sort.Sort는 Len, Less, Swap을 가진 sort.Interface를 받아 Less가 정하는 순서로 정렬합니다. slices.SortFunc는 같은 일을 비교 함수 cmp 하나로 받습니다.",
      sourceLabel: "Go standard library: package sort, package slices",
      sourceUrl: "https://pkg.go.dev/sort#Sort",
    },
    {
      title: "AWS SDK: retry_mode로 재시도 전략 고르기",
      scenario:
        "AWS SDK와 도구는 환경 변수 AWS_RETRY_MODE나 공유 설정의 retry_mode로 재시도 전략을 고릅니다. 모드는 standard, adaptive, legacy이고, standard는 지터를 더한 지수 백오프와 재시도 할당량을 쓰며 adaptive는 여기에 클라이언트 쪽 속도 제한을 더합니다.",
      sourceLabel: "AWS SDKs and Tools Reference Guide: Retry behavior",
      sourceUrl: "https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html",
    },
    {
      title: "gRPC: 서비스 설정의 이름으로 부하 분산 정책 고르기",
      scenario:
        "gRPC 클라이언트는 기본으로 pick_first를 쓰고, 서비스 설정을 바꿔 round_robin 같은 다른 정책으로 바꿀 수 있습니다. 직접 만든 정책은 로드 밸런서 레지스트리에 등록해야 서비스 설정에서 이름으로 가리킬 수 있습니다.",
      sourceLabel: "gRPC docs: Custom Load Balancing Policies",
      sourceUrl: "https://grpc.io/docs/guides/custom-load-balancing/",
    },
  ],
  alternatives: [
    {
      name: "상태",
      slug: "state",
      reason:
        "구조가 비슷하지만 누가 바꾸는지가 다릅니다. GoF의 전략은 보통 클라이언트가 구체 전략을 만들어 컨텍스트에 넘기고, 상태는 컨텍스트나 상태 객체가 다음 상태를 정합니다.",
    },
    {
      name: "템플릿 메서드",
      slug: "template-method",
      reason:
        "알고리즘 일부만 바꿀 때 씁니다. GoF는 템플릿 메서드가 상속으로 알고리즘의 일부를 바꾸고, 전략은 위임으로 알고리즘 전체를 바꾼다고 구분합니다.",
    },
    {
      name: "의존성 주입",
      slug: "dependency-injection",
      reason:
        "전략을 컨텍스트에 넣는 방법입니다. GoF는 클라이언트가 구체 전략을 만들어 컨텍스트에 넘기고, 그 뒤에는 컨텍스트하고만 상호작용한다고 설명합니다.",
    },
  ],
};
