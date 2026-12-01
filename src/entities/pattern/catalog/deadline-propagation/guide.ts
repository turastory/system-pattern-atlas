import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/deadline-propagation.tsv
// Envoy 설정은 research/verify/deadline-propagation/run.sh가 envoy --mode validate(v1.36.4)로 확인했습니다.
export const guide: PatternGuide = {
  whenToUse: [
    "호출이 여러 서비스를 거쳐 내려갑니다. 층마다 따로 정한 타임아웃은 위 층이 이미 포기한 사실을 모릅니다. Google SRE 책의 예에서 A가 30초 데드라인을 정하고 7초를 쓴 뒤 B를 부르면 B에는 23초를 넘기고, B가 4초를 쓰면 C에는 19초를 넘깁니다.",
    "과부하 때 큐에서 오래 기다린 요청이 생깁니다. 10초 데드라인 요청이 큐에서 11초를 보냈다면 처리해도 받아 줄 클라이언트가 없습니다. 큐에서 꺼낼 때와 단계마다 남은 시간을 확인해 버립니다. 이 시뮬레이션에서는 C가 느려지면 전파가 없을 때 C의 워커가 클라이언트가 포기한 요청을 처리합니다.",
    "gRPC나 Envoy처럼 전달 수단이 이미 있습니다. gRPC는 grpc-timeout 헤더로 남은 시간을 보내고, Java와 Go는 기본으로 전파합니다(C++은 따로 켭니다). gRPC 클라이언트는 데드라인을 정하지 않으면 사실상 끝없이 기다릴 수 있어, gRPC 문서는 항상 명시하라고 권합니다.",
  ],
  whenNotToUse: [
    "하위 호출이 없는 단일 호출입니다. 넘길 곳이 없으므로 타임아웃 하나로 충분합니다.",
    "데드라인이 지나도 이어 가야 하는 작업이 있습니다. SRE 책은 진행 상황을 체크포인트로 남기는 따라잡기 작업이라면 비싼 작업 직후가 아니라 체크포인트를 쓴 뒤에 데드라인을 확인하라고 합니다.",
    "기다리는 것 자체가 목적인 호출입니다. 리소스 변경을 지켜보는 watch 메서드가 그렇습니다. Dropbox Courier는 모든 메서드에 데드라인을 강제하되 이런 메서드만 명시적으로 끄게 합니다.",
  ],
  tradeoffs: [
    "절대 시각이 아니라 남은 시간을 보냅니다. gRPC는 데드라인을 이미 흐른 시간을 뺀 타임아웃으로 바꿔 보내 시계 차이(clock skew)를 피합니다. grpc-timeout 값은 8자리 이하 정수와 단위(H, M, S, m, u, n)입니다. 받는 쪽 시계가 보낸 쪽보다 앞서면 절대 시각 데드라인은 일찍 지나고, 뒤처지면 늦게까지 일합니다. 이 시뮬레이션에서는 clock skew 값을 바꿔 두 방식을 비교합니다.",
    "남은 시간에서 조금 떼어 내고 보냅니다. 받는 쪽은 받은 순간부터 시간을 재므로 네트워크를 건너는 동안 흐른 시간이 빠지지 않습니다. SRE 책은 전송 시간과 응답 후처리를 위해 몇백 ms를 줄이라고 합니다. Envoy의 grpc_timeout_header_offset은 grpc-timeout에서 정한 값을 빼, 호출자가 취소하기 전에 Envoy가 먼저 타임아웃을 낼 가능성을 높입니다.",
    "데드라인을 받아도 작업은 저절로 멈추지 않습니다. gRPC 서버는 데드라인이 지나면 호출을 취소하지만, 그 RPC를 위해 시작한 작업을 멈추는 것은 애플리케이션 몫입니다. 오래 걸리는 작업은 취소 여부를 주기적으로 확인하고, Go에서는 받은 context를 모든 하위 호출에 넘깁니다.",
    "Envoy는 서비스 안에서 쓴 시간을 모릅니다. Envoy는 x-envoy-expected-rq-timeout-ms에 기대 시간을 적어 보내고, respect_expected_rq_timeout을 켠 다음 Envoy는 이 값을 route timeout으로 씁니다. 서비스가 하위 호출에 남은 시간을 x-envoy-upstream-rq-timeout-ms로 실어 보내야 egress Envoy가 그 값으로 route timeout을 바꿉니다.",
    "Envoy는 내부 요청이 아니면 타임아웃 헤더를 지웁니다. x-envoy-expected-rq-timeout-ms와 x-envoy-upstream-rq-timeout-ms가 모두 대상입니다. 내부 여부는 x-forwarded-for, use_remote_address, internal_address_config로 정하고, v1.33부터는 internal_address_config에 없는 IP 주소를 내부로 보지 않습니다. use_remote_address를 켠 Envoy는 x-forwarded-for가 이미 있는 요청을 외부로 봅니다. 사이드카 ingress는 use_remote_address를 끄고, 호출하는 쪽 egress Envoy가 x-forwarded-for에 붙인 주소를 internal_address_config 범위에 넣습니다.",
  ],
  cases: [
    {
      title: "Google: RPC 트리의 데드라인 전파",
      scenario:
        "RPC 트리 전체가 같은 절대 데드라인을 씁니다. 데드라인은 프런트엔드처럼 스택 높은 곳에서 정합니다. 전파 없이 B가 C에 고정 20초를 주면, 이미 기한이 지난 요청을 C가 15초 남았다고 여기며 처리하는 사례를 듭니다.",
      sourceLabel: "Google SRE Book: Addressing Cascading Failures",
      sourceUrl: "https://sre.google/sre-book/addressing-cascading-failures/",
    },
    {
      title: "Dropbox Courier: 필수 데드라인과 쿼리 종료",
      scenario:
        "모든 메서드에 데드라인을 강제하고 자동 전파합니다. 사내 gRPC 프레임워크 Courier의 스텁이 데드라인을 API 경계 너머로 넘깁니다. Go에서는 context.WithDeadline으로 바뀌고, MySQL ORM이 데드라인을 SQL 주석에 실어 SQLProxy가 기한이 지난 쿼리를 KILL합니다.",
      sourceLabel: "Dropbox Tech Blog: Courier: Dropbox migration to gRPC",
      sourceUrl: "https://dropbox.tech/infrastructure/courier-dropbox-migration-to-grpc",
    },
    {
      title: "Twitter Finagle: Deadline 컨텍스트와 DeadlineFilter",
      scenario:
        "Deadline을 broadcast 컨텍스트로 실어 보냅니다. 이 컨텍스트는 프로세스 경계를 넘고, Deadline은 정한 시각과 마감 시각 두 타임스탬프로 직렬화됩니다. DeadlineFilter를 Enabled 모드로 켜면 기한이 지난 요청을 거절하되, 기본으로 10초 동안 요청의 20%까지만 거절합니다. 기본 모드인 DarkMode는 통계만 남깁니다.",
      sourceLabel: "GitHub: twitter/finagle Deadline.scala, DeadlineFilter.scala",
      sourceUrl:
        "https://github.com/twitter/finagle/blob/develop/finagle-core/src/main/scala/com/twitter/finagle/service/DeadlineFilter.scala",
    },
    {
      title: "Envoy 문서: 사이드카 사이 기대 타임아웃 (문서 기능)",
      scenario:
        "upstream 요청에 기대 타임아웃 헤더를 붙입니다. 받는 호스트는 x-envoy-expected-rq-timeout-ms를 보고 일찍 끝낼지 정할 수 있습니다. 값은 x-envoy-upstream-rq-timeout-ms 헤더나 route timeout에서 가져옵니다.",
      sourceLabel: "Envoy Docs: Router filter, x-envoy-expected-rq-timeout-ms",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/router_filter#x-envoy-expected-rq-timeout-ms",
    },
  ],
  alternatives: [
    {
      name: "타임아웃",
      slug: "timeout",
      reason:
        "호출이 한 단계일 때. 데드라인 전파는 처음 요청에 건 타임아웃을 남은 시간으로 바꿔 아래로 넘깁니다.",
    },
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "기한과 상관없이 처리 한도를 넘는 요청까지 줄여야 할 때. 함께 쓰면 기한이 지난 요청부터 버립니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "실패가 일시적일 때. 함께 쓰면 남은 기한이 다음 시도에 모자랄 때 재시도하지 않고 바로 실패시킵니다.",
    },
  ],
};
