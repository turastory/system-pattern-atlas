import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/bulkhead.tsv
export const guide: PatternGuide = {
  origin:
    "배의 선체를 나눈 칸막이(격벽)에서 온 이름입니다. 선체 한 칸이 뚫려도 그 칸에만 물이 차서 배가 가라앉지 않습니다. Netflix Hystrix는 의존성마다 스레드 풀을 나누는 방식으로 이 패턴을 쓰고, Shopify Semian은 Hystrix와 『Release It!』에서 착안했다고 밝힙니다.",
  whenToUse: [
    "한 서비스가 여러 의존성을 부릅니다. 느린 의존성 하나가 공용 스레드나 커넥션을 모두 쥐면 다른 의존성 호출까지 막힙니다. Azure 문서는 응답하지 않는 서비스 하나 때문에 커넥션 풀이 고갈되면 다른 서비스에도 요청을 보내지 못한다고 설명합니다. 이 시뮬레이션에서 공용 풀을 쓰면 inventory가 느려질 때 pricing 호출도 거절됩니다.",
    "중요한 소비자를 일반 소비자와 떼어 놓아야 합니다. 한 클라이언트가 몰려도 다른 클라이언트 몫은 남습니다. Google SRE 책은 클라이언트마다 요청 특성이 크게 다르면 한 클라이언트가 스레드의 25%까지만 쓰게 하는 방법을 듭니다.",
    "타임아웃만으로는 장애 초기의 자원을 지키지 못합니다. Shopify Semian 문서는 10초 쿼리가 정상인 데이터 저장소를 예로 듭니다. 서킷 브레이커가 열리기 전까지 모든 워커가 타임아웃을 기다리며 묶입니다. 한 저장소에 동시에 접근하는 워커 수를 제한하면 나머지 워커는 즉시 실패하고 용량은 조금만 줄어든다고 설명합니다.",
  ],
  whenNotToUse: [
    "자원 효율이 더 중요합니다. 칸마다 비어 있는 자리를 다른 칸이 쓰지 못합니다. Azure 문서는 덜 효율적인 자원 사용을 받아들일 수 없으면 이 패턴이 맞지 않는다고 합니다.",
    "나눌 만한 의존성이 없을 만큼 단순합니다. Azure 문서는 더해지는 복잡도가 필요 없을 때도 맞지 않는다고 합니다.",
    "플랫폼이 이미 격리를 제공합니다. Azure 문서는 API Management 요청 제한, AKS 리소스 제한 같은 플랫폼 기능을 애플리케이션 코드로 다시 만들지 말라고 합니다.",
  ],
  tradeoffs: [
    "스레드 풀은 기다림을 버릴 수 있고 세마포어는 그렇지 않습니다. 스레드 풀 격벽은 호출을 별도 스레드에서 돌려, 호출하는 쪽이 느린 호출을 두고 떠날 수 있습니다. 세마포어는 호출하는 쪽 스레드에서 돌므로 의존성이 느려지면 그 스레드가 네트워크 타임아웃까지 묶입니다. 대신 스레드 풀은 큐잉, 스케줄링, 컨텍스트 전환 비용이 들고, Netflix는 p99에서 9ms를 쟀습니다. Resilience4j Spring의 스레드 풀 격벽은 CompletionStage(CompletableFuture 등)를 돌려주는 메서드에만 쓸 수 있고, 다른 메서드에는 IllegalStateException을 던집니다.",
    "크기는 피크 처리량과 지연으로 정합니다. Hystrix는 정상일 때 피크 초당 요청 수에 p99 지연(초)을 곱하고 여유를 더하라고 합니다. 풀은 부하를 버리는 주된 도구이므로 가능한 작게 둡니다. 이 시뮬레이션에서는 의존성마다 초당 20회, 약 50ms라 평소 허가를 1~3개만 쓰고, 의존성마다 maxConcurrentCalls 10을 둡니다.",
    "넘치는 호출은 기다리거나 바로 실패합니다. Resilience4j 세마포어 격벽은 maxWaitDuration(기본 0) 동안 기다린 뒤 BulkheadFullException으로 실패하고, 기다리는 동안 호출하는 쪽 스레드가 막힙니다. 스레드 풀 격벽은 ThreadPoolExecutor 규칙대로 코어 스레드, 큐(queueCapacity 기본 100), 최대 스레드 순으로 받고 그다음은 거절합니다. 이 시뮬레이션에서 공용 풀에 maxWaitDuration 500ms를 주면 pricing 호출이 inventory 호출 뒤에서 기다립니다.",
    "Envoy의 circuit_breakers 한도는 커넥션 풀 형태의 격벽입니다. Envoy 문서는 이를 circuit breaking이라 부릅니다. upstream 클러스터마다 max_connections, max_pending_requests, max_requests(기본 각 1024)와 max_retries(기본 3)를 둡니다. 대기 요청이나 동시 요청 한도를 넘친 요청은 503과 x-envoy-overloaded 헤더를 받고, upstream_rq_pending_overflow 카운터가 오릅니다. 한도는 워커 스레드가 함께 쓰고, 클러스터와 우선순위마다 따로 셉니다.",
    "격벽 안의 호출에도 타임아웃이 있어야 합니다. 없으면 멈춘 의존성이 자기 칸을 영영 차지합니다. JVM은 스레드를 강제로 멈추지 못하고 interrupt만 보낼 수 있어, Hystrix는 HTTP 클라이언트의 연결과 읽기 타임아웃을 꼭 설정하라고 합니다.",
  ],
  cases: [
    {
      title: "Netflix Hystrix: 의존성마다 스레드 풀",
      scenario:
        "의존성마다 스레드 풀을 따로 둡니다. 한 의존성의 지연은 그 풀의 스레드만 채우고 Tomcat 요청 스레드는 지킵니다. 풀 기본 크기는 10이고, 지연이 아주 짧은 호출에는 스레드 비용을 피해 세마포어를 쓸 수 있습니다.",
      sourceLabel: "Netflix Hystrix Wiki: How it Works",
      sourceUrl: "https://github.com/Netflix/Hystrix/wiki/How-it-Works",
    },
    {
      title: "Shopify Semian: 프로세스를 넘는 티켓",
      scenario:
        "자원마다 동시 접근 수를 서버 전체에서 셉니다. Ruby 서버의 MySQL, Redis 같은 자원마다 티켓(ticket)을 두고 SysV 세마포어로 프로세스 사이에서 나눕니다. 티켓 수 대신 quota를 주면 등록된 워커 수에 비례해 티켓이 정해집니다(예: 0.51이면 워커의 약 절반).",
      sourceLabel: "GitHub: Shopify/semian README",
      sourceUrl: "https://github.com/Shopify/semian",
    },
    {
      title: "Istio 문서: 커넥션 풀 한도로 호출 끊기 (문서 예시)",
      scenario:
        "커넥션 풀 한도를 넘친 요청을 503으로 끊습니다. DestinationRule의 connectionPool에 maxConnections 1, http1MaxPendingRequests 1을 겁니다. 동시 연결 3개로 30번 부르자 63.3%가 503을 받았고, upstream_rq_pending_overflow가 21로 올랐습니다.",
      sourceLabel: "Istio Docs: Circuit Breaking",
      sourceUrl: "https://istio.io/latest/docs/tasks/traffic-management/circuit-breaking/",
    },
  ],
  alternatives: [
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "실패한 대상 호출 자체를 멈추고 싶을 때. 격벽은 피해 범위를 묶고, 브레이커는 계속 실패하는 대상을 잠시 부르지 않습니다. 함께 자주 씁니다.",
    },
    {
      name: "셀 기반 아키텍처",
      reason:
        "격리 단위를 스레드 풀이 아니라 서비스 스택 전체로 키울 때. 셀 하나가 장애 나도 다른 셀의 고객은 영향받지 않습니다.",
    },
    {
      name: "셔플 샤딩",
      reason:
        "한 칸 안의 고객이 함께 영향받는 범위까지 줄이고 싶을 때. 고객마다 겹치는 조합이 적은 자원 묶음을 줍니다.",
    },
  ],
};
