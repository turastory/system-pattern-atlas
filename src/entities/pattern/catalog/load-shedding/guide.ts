import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/load-shedding.tsv
// Envoy 설정은 research/verify/load-shedding/run.sh가 envoy --mode validate(v1.36.4)로 확인했습니다.
export const guide: PatternGuide = {
  whenToUse: [
    "처리 용량보다 많은 요청이 몰릴 수 있는 서버에 둡니다. 일이 자원보다 많으면 서버는 느려지고, 지연이 클라이언트 타임아웃을 넘으면 요청이 실패하기 시작합니다. 클라이언트가 떠난 뒤 끝낸 일은 모두 낭비입니다. AWS Builders' Library는 과부하 상황에서 가장 하지 말아야 할 일이 일을 낭비하는 것이라고 말합니다. 이 시뮬레이션(용량 약 160/s, 요청 240/s)에서 부하 차단이 없으면 goodput이 0까지 떨어지고, Envoy adaptive_concurrency를 두면 용량에 가깝게 유지됩니다.",
    "중요한 요청과 덜 중요한 요청이 같은 서버로 옵니다. 넘치는 만큼만 덜 중요한 요청부터 버리면 핵심 기능의 용량이 남습니다. Google은 요청마다 CRITICAL_PLUS부터 SHEDDABLE까지 네 단계 중요도를 붙이고, 과부하된 태스크는 낮은 중요도의 요청을 더 일찍 거절합니다.",
    "몰림이 끝난 뒤에도 쌓인 큐 때문에 회복하지 못하는 것을 막습니다. 큐에 남은 요청은 클라이언트가 이미 떠났어도 서버가 처리합니다. 이 시뮬레이션에서 부하 차단이 없으면 요청이 용량 아래(120/s)로 줄어든 뒤 3초 동안도 goodput이 0입니다. 그동안 서버는 기다리는 사람이 없는 요청만 처리합니다.",
  ],
  whenNotToUse: [
    "호출자마다 약속한 사용량을 지키게 하려면 레이트 리밋을 씁니다. 부하 차단은 서버의 현재 상태를 보고 자르고, 누가 보냈는지는 보지 않습니다. Stripe는 사용자별 초당 요청 수를 제한하는 rate limiter와 시스템 전체 상태로 판단하는 load shedder를 따로 둡니다.",
    "요청을 잃으면 안 되고 늦게 처리해도 되면 큐에 넣습니다. 비동기로 받아 둘 수 있는 작업은 거절하는 대신 큐 기반 부하 평준화로 소비 속도에 맞춰 처리합니다.",
    "거절하는 비용이 처리하는 비용에 가까우면 서버 안에서 버려도 소용이 적습니다. Google SRE 책은 거절에도 자원이 들어, 백엔드가 CPU 대부분을 거절에만 쓰면서 과부하될 수 있다고 말합니다. 거절을 프록시나 클라이언트 쪽으로 옮깁니다. Google은 클라이언트가 최근 요청 수와 수락 수를 비교해 보내기 전에 버리는 적응형 스로틀링을 씁니다.",
  ],
  tradeoffs: [
    "고정 한도는 정하기 어렵고, 적응형 한도는 지연을 보고 스스로 움직입니다. AWS는 로드 밸런서의 최대 연결 수가 너무 낮으면 늘어난 요청을 잘라 버리고, 너무 높으면 서버가 느려져 응답하지 않게 된다고 말합니다. Netflix concurrency-limits는 Little의 법칙(동시 처리 수 = 평균 RPS x 평균 지연)을 바탕으로, TCP 혼잡 제어처럼 지연 변화를 보고 동시 처리 한도를 찾습니다. Envoy adaptive_concurrency는 기울기 (minRTT + buffer) / sampleRTT를 0.5에서 2.0 사이로 자르고 한도에 곱한 뒤 그 제곱근을 더합니다.",
    "Envoy adaptive_concurrency는 minRTT를 잴 때 스스로 요청을 거절합니다. minRTT를 재는 동안 한도는 min_concurrency(기본 3)로 고정되고, request_count(기본 50)개 요청이 끝나야 원래 한도로 돌아옵니다. 이 측정은 interval마다 되풀이되므로 jitter로 호스트끼리 시각을 어긋나게 합니다. 지연이 minRTT 근처에 머물면 한도는 max_concurrency_limit(기본 1000)까지 오릅니다. 이 시뮬레이션에서 한도가 1000인 채 부하가 몰리면, 한도가 내려오기까지 약 1.5초 동안 p90 지연이 최대 270ms까지 오릅니다. Envoy가 헬스체크로 표시한 요청은 한도와 지연 표본에서 빠집니다.",
    "큐는 짧게 두고 오래 기다린 요청은 버립니다. Google SRE 책은 트래픽이 고른 시스템이라면 큐 길이를 스레드 풀 크기의 50% 이하로 두는 편이 보통 낫다고 말합니다. Amazon은 요청이 큐에 머문 시간에 상한을 두고, 너무 오래된 요청은 꺼낼 때 버리며, 프로토콜이 허락하면 LIFO 큐를 씁니다. Facebook은 큐가 최근 N(예: 100ms) 동안 비지 않았으면 큐 대기 한도를 M(예: 5ms)으로 줄이는 CoDel 변형과, 큐가 생기면 최신 요청부터 처리하는 adaptive LIFO를 함께 씁니다. 이 시뮬레이션에서 500ms 넘게 기다린 요청을 버리면 goodput은 지키지만 p90 지연은 560ms입니다.",
    "거절된 클라이언트가 바로 재시도하면 부하가 다시 늡니다. Google SRE 책은 과부하일 때 일찍, 싸게 실패하라고 권합니다. 거절 응답은 보통 503이고, Envoy adaptive_concurrency는 concurrency_limit_exceeded_status로 바꿀 수 있습니다. 클라이언트에는 재시도 예산과 백오프를 둡니다.",
    "부하 차단은 지표와 오토스케일링 신호를 가립니다. AWS는 트래픽의 60%를 버리는 서비스의 중앙값 지연이 아주 좋아 보일 수 있다며, 실패한 요청의 지연을 섞지 말라고 합니다. CPU 기준 오토스케일링과 같은 CPU 목표로 부하를 버리면, 부하 차단이 CPU를 낮게 붙잡아 새 인스턴스가 늦게 뜨거나 뜨지 않습니다.",
  ],
  cases: [
    {
      title: "Amazon: 큐 대기 시간 상한과 헬스체크 우선",
      scenario:
        "Amazon 서비스는 큐에서 너무 오래 기다린 요청을 버립니다. 요청이 큐에 머문 시간에 상한을 두고, 큐에서 꺼낼 때 그 시간을 확인합니다. 가장 중요한 요청은 로드 밸런서의 ping입니다. ping에 늦게 답하면 로드 밸런서가 그 서버로 새 요청을 한동안 보내지 않습니다. 부하 테스트의 목표는 사용률이 꽉 찰 때 goodput이 평평하게 유지되는 것입니다.",
      sourceLabel: "AWS Builders' Library: Using load shedding to avoid overload",
      sourceUrl:
        "https://builder.aws.com/content/3Eun1EEyX6p2e3VYNyRLSJzLuMV/using-load-shedding-to-avoid-overload",
    },
    {
      title: "Google: 요청 중요도별 거절",
      scenario:
        "요청마다 중요도를 붙여 과부하 때 덜 중요한 요청부터 거절합니다. 중요도는 CRITICAL_PLUS, CRITICAL, SHEDDABLE_PLUS, SHEDDABLE 네 단계이고, 운영 작업이 보내는 요청의 기본값은 CRITICAL입니다. 과부하 신호로는 프로세스의 활성 스레드 수로 센 실행기 부하 평균을 씁니다.",
      sourceLabel: "Google SRE Book: Handling Overload",
      sourceUrl: "https://sre.google/sre-book/handling-overload/",
    },
    {
      title: "Stripe: 중요 요청 몫을 남기는 load shedder",
      scenario:
        "API 앞에 rate limiter 두 종류와 load shedder 두 종류를 둡니다. fleet usage load shedder는 인프라의 일정 몫(예: 20%)을 중요한 요청에 남기고, 나머지 80%를 넘는 중요하지 않은 요청을 503으로 거절합니다. worker utilization load shedder는 요청을 중요 메서드, POST, GET, 테스트 모드 네 종류로 나눠 워커가 과부하되면 테스트 모드부터 버립니다.",
      sourceLabel: "Stripe Blog: Scaling your API with rate limiters",
      sourceUrl: "https://stripe.com/blog/rate-limiters",
    },
    {
      title: "Uber: 저장소 노드의 우선순위 부하 차단",
      scenario:
        "Docstore와 Schemaless는 과부하 판단을 저장소 노드로 옮겼습니다. 둘 다 MySQL 위에 만든 데이터베이스입니다. 쿼리 계층의 정적 쿼터 기반 레이트 리밋이 실패한 뒤, 저장소 노드에서 동시 처리 수를 주 신호로 삼는 부하 차단기를 뒀습니다. 우선순위를 보지 않던 CoDel 큐를 우선순위를 아는 Cinnamon으로 바꿔 낮은 우선순위 요청부터 버립니다. 토큰 버킷 리미터를 쓸 때보다 과부하에서 처리량은 80% 늘고(평균 5,400 대 3,000 QPS) P99 지연은 약 70% 줄었습니다.",
      sourceLabel: "Uber Blog: From static rate limiting to intelligent load management",
      sourceUrl:
        "https://www.uber.com/blog/from-static-rate-limiting-to-intelligent-load-management/",
    },
  ],
  alternatives: [
    {
      name: "레이트 리밋",
      slug: "rate-limiting",
      reason:
        "호출자별로 약속한 한도에서 자를 때. 서버 여력과 상관없이 정해 둔 속도를 넘는 요청을 429로 거절합니다. 함께 자주 씁니다.",
    },
    {
      name: "큐 기반 부하 평준화",
      reason:
        "넘치는 요청을 버리지 않고 늦게 처리해도 될 때. 큐에 쌓아 두고 처리할 수 있는 속도로 꺼냅니다.",
    },
    {
      name: "단계적 기능 축소",
      slug: "graceful-degradation",
      reason:
        "요청을 버리는 대신 응답의 품질을 낮출 때. 과부하에서 덜 정확하거나 덜 완전한 결과를 싸게 돌려줍니다.",
    },
    {
      name: "클라이언트 적응형 스로틀링",
      reason:
        "거절 비용까지 줄여야 할 때. 클라이언트가 최근 거절 비율을 보고 요청을 보내기 전에 버립니다.",
    },
    {
      name: "배압",
      reason:
        "보내는 쪽 속도를 늦출 수 있을 때. 받는 쪽이 버리는 대신 보내는 쪽에 천천히 보내라고 알립니다.",
    },
  ],
};
