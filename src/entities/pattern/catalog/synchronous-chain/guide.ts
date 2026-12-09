import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/synchronous-chain.tsv
// 시뮬레이션 기록: research/verify/synchronous-chain (go test, 시드 1, 실행마다 요청 100,000개,
// 가상 시계; evidence/verify/synchronous-chain). 한 머신에서 돌린 로컬 실행입니다.
export const guide: PatternGuide = {
  whenToUse: [
    "서비스가 답하기 전에 다른 서비스를 동기로 불러야 할 때. Microsoft의 .NET 마이크로서비스 가이드는 클라이언트에 답하려고 다른 마이크로서비스에 HTTP 요청을 보내야 한다면 일부 서비스가 실패할 때 회복력이 없는 구조라고 씁니다. 이 시뮬레이션에서 가용성 99.9%인 서비스 8개를 거친 요청은 99.16%만 성공했습니다.",
    "트레이스에서 스팬이 서비스를 건너 깊게 중첩될 때. OpenTelemetry 문서는 트레이스가 요청이 지나간 전체 경로를 보여 주고, 부모 스팬 ID로 자식 스팬이 중첩된다고 설명합니다. 스팬마다 시작과 끝 시각이 있어 사슬의 깊이와 단계별 시간을 함께 읽을 수 있습니다.",
    "서비스마다 목표를 지키는데 앞단의 목표가 깨질 때. 사슬의 성공률은 단계 성공률의 곱에 가깝습니다. 이 항목의 Prometheus 규칙 예제에서 99.9%를 지키는 서비스 네 개의 곱은 99.6%로 99.9% 목표 아래였고, promtool 테스트에서 경보가 울렸습니다.",
  ],
  whenNotToUse: [
    "클라이언트 앱이 실시간 화면용 데이터를 조회할 때. Microsoft 가이드는 요청-응답 통신이 클라이언트 앱의 실시간 UI용 조회에 특히 잘 맞고, 마이크로서비스 아키텍처에서 대부분의 조회에 쓰게 될 것이라고 씁니다. 안티패턴은 이 요청을 처리하려고 서비스 뒤에서 다시 동기 호출이 줄줄이 이어지는 경우입니다.",
    "응답에 하위 서비스의 결과가 꼭 들어가야 할 때. Microsoft 가이드도 가능하면 비동기로 하라고 쓰고, microservices.io는 메시징에서 요청-응답형 통신이 더 복잡해진다고 씁니다. 사슬로 남는 호출에는 타임아웃을 두고, Google SRE 책처럼 처음 요청의 기한을 하위 RPC에 그대로 넘깁니다.",
    "병렬로 부르면 해결된다고 볼 때. 팬아웃은 기다리는 시간을 줄이지만 모든 서비스가 성공해야 답한다는 조건은 그대로입니다. 이 시뮬레이션에서 서비스 8개의 p50은 48.07ms에서 12.78ms로 줄었지만 성공률은 둘 다 99.16%였고, p99는 112.52ms로 남았습니다.",
  ],
  cases: [
    {
      title: "Netflix Hystrix: 의존성 30개의 가용성 계산",
      scenario:
        "의존성이 늘수록 가용성은 곱으로 떨어집니다. Hystrix 문서는 가용성 99.99%인 서비스 30개에 의존하는 애플리케이션이 99.7%가 되어, 요청 10억 개 중 300만 개가 실패하고 한 달에 2시간 넘게 멈춘다고 계산합니다. 트래픽이 많을 때 하위 의존성 하나가 느려지면 모든 서버의 자원이 몇 초 만에 포화될 수 있다고도 씁니다.",
      sourceLabel: "Netflix/Hystrix wiki: Home",
      sourceUrl: "https://github.com/Netflix/Hystrix/wiki",
    },
    {
      title: "eShopOnContainers: 동기 조회 대신 필요한 속성만 복제",
      scenario:
        "주문 서비스가 사용자 데이터를 묻지 않고 복제해 둡니다. Microsoft의 예제 애플리케이션에서 사용자 데이터는 identity-api 서비스의 User가 맡습니다. Ordering 서비스는 주문에 필요한 사용자 데이터를 identity-api에 묻지 않고, 같은 ID를 쓰는 Buyer 엔터티로 필요한 속성만 저장합니다. 가이드는 다른 서비스의 데이터를 통합 이벤트로 복제해 최종 일관성으로 맞추라고 권합니다.",
      sourceLabel: "Microsoft Learn: Communication in a microservice architecture",
      sourceUrl:
        "https://learn.microsoft.com/en-us/dotnet/architecture/microservices/architect-microservice-container-applications/communication-in-microservice-architecture",
    },
    {
      title: "Google SRE: RPC 트리 전체에 같은 기한",
      scenario:
        "하위 RPC는 처음 요청의 기한을 그대로 씁니다. Google SRE 책은 하위 서버에 RPC를 보낼 때 기한을 새로 정하지 말고 데드라인 전파를 쓰라고 씁니다. 프런트엔드처럼 스택 위에서 정한 기한을 처음 요청에서 뻗어 나간 RPC 트리 전체가 같은 절대 기한으로 씁니다. 기한이 없거나 너무 길면 이미 지나간 짧은 문제가 서버가 재시작할 때까지 자원을 계속 쓴다고 경고합니다.",
      sourceLabel: "Google SRE Book: Addressing Cascading Failures",
      sourceUrl: "https://sre.google/sre-book/addressing-cascading-failures/",
    },
  ],
  alternatives: [
    {
      name: "큐 기반 부하 평준화",
      slug: "queue-based-load-leveling",
      reason:
        "응답에 필요 없는 일을 큐 뒤로 넘깁니다. 이 시뮬레이션에서 진입 서비스와 브로커만 거쳐 답하자 서비스 8개가 관여해도 응답 성공률은 99.80%였습니다.",
    },
    {
      name: "데드라인 전파",
      slug: "deadline-propagation",
      reason:
        "남는 사슬의 기다림에 끝을 둡니다. Google SRE 책은 처음 요청에서 뻗어 나간 RPC 트리 전체가 같은 절대 기한을 쓰게 하라고 씁니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "사슬의 한 단계가 계속 실패하면 그 단계를 부르지 않고 바로 실패합니다. 느린 의존성이 호출하는 쪽의 자원을 묶어 두는 시간을 줄입니다.",
    },
    {
      name: "연쇄 장애",
      slug: "cascading-failure",
      reason:
        "동기 호출 사슬에서는 하위 하나의 지연이 위쪽 모든 서비스를 함께 묶습니다. Hystrix 문서는 느려진 의존성 하나가 몇 초 만에 모든 서버의 자원을 포화시킬 수 있다고 씁니다.",
    },
    {
      name: "잦은 I/O",
      slug: "chatty-io",
      reason:
        "사슬과 함께 나타나기 쉬운 호출 방식입니다. Microsoft 가이드는 프로세스 안의 메서드 호출을 서비스 RPC로 그대로 옮기면 잦고 비효율적인 통신이 되어 분산 환경에서 성능이 나쁘다고 씁니다.",
    },
    {
      name: "동기 I/O",
      slug: "synchronous-io",
      reason:
        "이름이 비슷하지만 다른 문제입니다. 동기 호출 사슬은 서비스 사이 호출의 구조이고, 동기 I/O는 스레드를 막는 I/O 방식입니다. Microsoft 가이드도 스레드를 막지 않는 비동기 코드로 불러도 HTTP 프로토콜은 동기라고 구분합니다.",
    },
  ],
};
