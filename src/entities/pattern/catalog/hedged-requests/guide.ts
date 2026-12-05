import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/hedged-requests.tsv
// Envoy 설정은 research/verify/hedged-requests/run.sh가 envoyproxy/envoy:v1.36.4로 검사하고,
// 0.5초 뒤 답하는 복제본 둘 앞에서 헤지를 켜고 끈 결과를 기록합니다.
export const guide: PatternGuide = {
  origin:
    "Jeffrey Dean과 Luiz André Barroso가 2013년 CACM 글 『The Tail at Scale』에서 이름 붙였습니다. 클라이언트가 가장 알맞다고 보는 복제본에 먼저 보내고, 잠시 뒤 두 번째 요청으로 대비한다는 뜻입니다.",
  whenToUse: [
    "같은 읽기에 답할 수 있는 복제본이 여럿일 때. 『The Tail at Scale』은 복제본을 여럿 두는 방식이 대부분 읽기 전용이고 일관성 요구가 느슨한 데이터에서 특히 효과적이라고 합니다. 예로 하루 한 번 모델을 바꾸는 맞춤법 교정 서비스와, 같은 청크의 복제본이 여럿인 분산 파일 시스템을 듭니다. 헤지 요청은 이 복제본으로 요청 하나의 지연 편차를 줄입니다.",
    "느린 원인이 요청이 아니라 서버 쪽 간섭일 때. 같은 논문은 지연의 원인이 요청 자체보다 다른 간섭인 경우가 많아 헤지가 통한다고 설명합니다. 이 시뮬레이션에서 복제본 B가 1초 멈추면 가장 느린 읽기가 980ms인데, hedgingDelay 200ms를 두면 370ms로 줄고 추가 시도는 11%입니다.",
    "한 요청이 많은 서버의 응답을 모아야 할 때. 서버 하나가 100번에 1번 1초 걸려도, 이런 서버 100대의 응답을 모두 모으는 요청은 63%가 1초를 넘깁니다. 드문 지연이 팬아웃 때문에 흔한 지연이 됩니다.",
  ],
  whenNotToUse: [
    "여러 번 실행되면 안 되는 쓰기. 진 사본도 이미 실행됐을 수 있습니다. gRPC는 여러 번 실행해도 문제없는 메서드에만 헤지를 켜라고 하고, Finagle은 nonIdempotent로 표시한 엔드포인트의 백업 요청을 끕니다.",
    "모든 복제본이 함께 느려지는 지연. 헤지가 지연을 거의 줄이지 못합니다. 『The Tail at Scale』은 이 기법이 지연 원인이 여러 복제본에 함께 걸리지 않을 때만 효과가 있다고 합니다. 이 시뮬레이션에서 모든 복제본이 4배 느려지면 추가 시도는 47%가 되지만 평균 지연은 378ms에서 351ms로만 줄어듭니다.",
    "쓰는 gRPC 클라이언트가 헤지를 구현하지 않았을 때. gRFC A6은 Java, .NET, Node에 구현됐고 Go와 C-Core에는 헤지를 뺀 재시도만 구현됐다고 적습니다. grpc-go의 서비스 설정 파서는 retryPolicy만 읽으므로, hedgingPolicy를 넣어도 Go 클라이언트에서는 헤지가 나가지 않습니다.",
  ],
  cases: [
    {
      title: "Google BigTable: 10ms 헤지와 tied request",
      scenario:
        "Google은 BigTable 읽기의 꼬리 지연을 헤지로 줄였습니다. 서버 100대에 흩어진 1,000개 키를 읽는 벤치마크에서 10ms 뒤 헤지를 보내자 99.9번째 백분위 지연이 1,800ms에서 74ms로 줄었고, 요청은 2%만 늘었습니다. 두 서버의 큐에 함께 넣고 먼저 시작한 쪽이 다른 쪽을 취소하는 tied request를 1ms 간격으로 쓰자, 거의 쉬고 있는 클러스터에서 99.9번째 백분위 읽기 지연이 98ms에서 61ms로 줄었습니다.",
      sourceLabel: "Dean, Barroso: The Tail at Scale (CACM, 2013)",
      sourceUrl: "https://www.barroso.org/publications/TheTailAtScale.pdf",
    },
    {
      title: "Apache Cassandra: speculative_retry",
      scenario:
        "Cassandra 코디네이터는 읽기를 일관성 수준을 채울 만큼의 복제본에만 보냅니다. 테이블 옵션 speculative_retry는 복제본이 느릴 때 다른 복제본에도 읽기를 보내는 시점을 정하고, 기본값은 99PERCENTILE입니다. 문서는 추가 복제본을 자주 읽으면 클러스터 성능이 나빠질 수 있으니 모르면 기본값을 두라고 합니다.",
      sourceLabel: "Apache Cassandra 5.0 docs: Data definition, Speculative retry options",
      sourceUrl: "https://cassandra.apache.org/doc/5.0/cassandra/developing/cql/ddl.html",
    },
    {
      title: "Finagle: 백업 요청과 maxExtraLoad",
      scenario:
        "Finagle 클라이언트는 여러 번 보내도 안전한 요청에 백업 요청을 보냅니다. 기다리는 시간은 최근 응답의 100 × (1 - maxExtraLoad)번째 백분위 지연이고, maxExtraLoad가 0.01이면 p99입니다. maxExtraLoad로 만든 로컬 재시도 예산이 지연이 갑자기 바뀔 때 백업이 넘치지 않게 막습니다.",
      sourceLabel: "Finagle User Guide: MethodBuilder, Idempotency",
      sourceUrl: "https://twitter.github.io/finagle/guide/MethodBuilder.html",
    },
    {
      title: "Envoy: hedge_on_per_try_timeout",
      scenario:
        "Envoy는 요청 하나의 per-try timeout이 지났을 때만 헤지합니다. 시간이 지난 첫 요청을 끊지 않고 재시도를 보내 늦은 응답도 기다리고, 재시도 정책상 좋은 첫 응답을 돌려줍니다. 이 페이지의 설정을 Envoy v1.36.4에서 0.5초 뒤 답하는 복제본 둘 앞에 두자 헤지를 켰을 때는 약 0.5초에 200을, 끄면 두 시도가 모두 0.3초에 끊겨 약 0.6초에 504를 돌려줬습니다.",
      sourceLabel: "Envoy docs: HTTP routing, Request hedging",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/v1.36.4/intro/arch_overview/http/http_routing#request-hedging",
    },
    {
      title: "gRPC: hedgingPolicy",
      scenario:
        "gRPC 서비스 설정의 hedgingPolicy는 maxAttempts, hedgingDelay, nonFatalStatusCodes로 헤지를 정합니다. nonFatalStatusCodes에 든 코드가 오면 다음 사본을 바로 보내고, 다른 코드가 오면 남은 RPC를 모두 취소하고 오류를 돌려줍니다. maxAttempts는 클라이언트 기본 상한 5를 넘으면 5로 다룹니다. 한 메서드에는 retryPolicy와 hedgingPolicy 중 하나만 씁니다.",
      sourceLabel: "gRFC A6: gRPC Retry Design",
      sourceUrl: "https://github.com/grpc/proposal/blob/master/A6-client-retries.md",
    },
  ],
  alternatives: [
    {
      name: "재시도",
      slug: "retry",
      reason:
        "실패를 받은 뒤 다시 보내도 될 때. 지연은 줄이지 못하지만 정상일 때 부하를 더하지 않습니다. gRPC A6은 헤지를 실패를 받기도 전에 원래 RPC를 재시도하는 것으로 볼 수 있다고 합니다.",
    },
    {
      name: "타임아웃",
      slug: "timeout",
      reason:
        "느린 응답을 기다리지 않고 끊기만 하면 될 때. 사본을 보내지 않으므로 끊긴 요청은 실패로 끝납니다. Envoy는 per-try timeout을 헤지를 보내는 시점으로도 씁니다.",
    },
    {
      name: "재시도 예산",
      slug: "retry-budget",
      reason:
        "재시도와 헤지가 더하는 부하를 함께 묶을 때. Finagle은 백업 요청의 예산을 클라이언트 재시도 예산과 함께 확인합니다.",
    },
    {
      name: "꼬리 지연 증폭",
      slug: "tail-latency-amplification",
      reason:
        "헤지 요청이 막는 문제입니다. 요청 하나가 여러 서버의 응답을 모두 기다리면 가장 느린 서버가 전체 지연을 정합니다.",
    },
  ],
};
