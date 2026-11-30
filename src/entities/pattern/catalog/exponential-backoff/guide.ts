import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/exponential-backoff.tsv
// gRPC 설정은 research/verify/exponential-backoff/run.sh가 grpc-go v1.85.0에 넣어 확인하고,
// 항상 UNAVAILABLE을 돌려주는 서버로 시도 사이 간격을 재서 공식과 맞는지 봅니다.
export const guide: PatternGuide = {
  whenToUse: [
    "실패가 언제 풀릴지 모를 때 씁니다. 첫 간격이 짧아 잠깐의 실패는 금방 다시 시도하고, 간격이 배수로 늘어 긴 장애에는 시도가 줄어듭니다. 이 페이지의 설정(maxAttempts 5)은 재시도 4번을 약 1.2초(100+200+400+500ms)에 걸쳐 나눠 씁니다. 같은 4번을 100ms 고정 간격으로 쓰면 약 0.4초 만에 다 써서, 그보다 긴 장애에서는 호출이 실패합니다.",
    "한 번에 한 요청씩 기다리는 클라이언트에 잘 듣습니다. Marc Brooker는 클라이언트 수가 정해져 있고 앞 요청이 끝나야 다음 요청을 보내는 경우와 짧은 과부하에는 백오프가 크게 돕는다고 설명합니다. 클라이언트가 물러나는 만큼 서버로 가는 일이 줄어듭니다.",
    "실패 종류에 따라 물러나는 정도를 달리할 때 씁니다. AWS SDK의 2026년 재시도 동작은 일시적 오류에 기본 간격 50ms, 스로틀링 오류에 1,000ms에서 시작해 두 배씩 늘립니다. 서버가 요청을 줄이라고 알린 경우에 더 오래 기다립니다.",
  ],
  whenNotToUse: [
    "오래 가는 과부하는 백오프로 줄지 않습니다. 서로 모르는 많은 클라이언트가 새 요청을 계속 보내면, 각자 물러나도 서버로 가는 일은 줄지 않습니다. Brooker는 백오프가 좋은 재시도 정책을 대신하지 못한다고 말합니다. 재시도 비율은 재시도 예산으로 묶습니다.",
    "사용자가 기다리는 요청에는 긴 백오프를 두지 않습니다. Azure 아키텍처 센터는 대화형 웹 앱은 짧은 간격으로 몇 번만 재시도하고 실패를 보여 주며, 배치 작업에는 지수로 늘어나는 간격과 더 많은 재시도가 맞을 수 있다고 말합니다.",
    "서버가 재시도 시점을 알려 주면 계산한 간격 대신 그 값을 씁니다. gRPC는 grpc-retry-pushback-ms를 받으면 그만큼 기다렸다가 재시도하고, 다음 재시도의 간격은 initialBackoff부터 다시 셉니다. HTTP에서는 Retry-After 헤더가 같은 일을 합니다.",
  ],
  tradeoffs: [
    "상한을 꼭 둡니다. 지수 함수는 빨리 커져서, 100ms를 10번 두 배로 늘리면 100초가 넘습니다. Resilience4j는 waitDuration과 enableExponentialBackoff를 설정하고 exponentialMaxWaitDuration을 비우면 상한 없이 늘립니다. 상한이 없으면 서비스가 돌아온 뒤에도 클라이언트는 이미 정한 긴 대기를 끝까지 채웁니다.",
    "상한에 닿은 뒤로는 고정 간격 재시도와 같습니다. AWS Builders' Library는 상한을 두면 모든 클라이언트가 상한 간격으로 계속 재시도하게 되므로, 재시도 횟수를 제한하고 실패를 더 일찍 처리한다고 설명합니다. 대기 시간을 다 더한 값이 호출 데드라인 안에 드는지도 확인합니다.",
    "백오프만으로는 함께 실패한 클라이언트가 함께 돌아옵니다. 간격에 무작위 값을 섞는 방법은 제품마다 다릅니다. AWS SDK는 0부터 계산한 간격 사이의 값(full jitter)을, gRPC는 계산한 간격에 0.8에서 1.2 사이 값을 곱합니다. Envoy는 0부터 현재 간격 사이 값을 씁니다. 방법의 차이는 지터 항목에서 다룹니다.",
    "공식과 기본값은 제품마다 다릅니다. gRPC retryPolicy는 initialBackoff, maxBackoff, backoffMultiplier를 모두 적어야 하고 기본값이 없습니다. Resilience4j는 waitDuration에서 시작해 exponentialBackoffMultiplier(비우면 1.5)를 곱합니다. Envoy retry_back_off는 base_interval 기본 25ms, max_interval 기본 base_interval의 10배입니다. AWS SDK는 상한이 20초입니다.",
  ],
  cases: [
    {
      title: "TCP 재전송 타이머 (RFC 6298)",
      scenario:
        "TCP는 재전송 타이머가 만료되면 RTO를 두 배로 늘립니다. RTO는 재전송 타임아웃입니다. RFC 6298은 이를 타이머 백오프라 부르고, 두 배로 늘리는 값에 60초 이상의 상한을 둘 수 있게 합니다.",
      sourceLabel: "RFC 6298: Computing TCP's Retransmission Timer",
      sourceUrl: "https://www.rfc-editor.org/rfc/rfc6298#section-5",
    },
    {
      title: "AWS SDK: 오류 종류별 기본 간격과 20초 상한",
      scenario:
        "AWS SDK는 오류 종류별 기본 간격을 20초까지 두 배씩 늘립니다. 대기 시간은 random(0, 1) × min(20초, 기본 간격 × 2^재시도)입니다. 기본 간격은 일시적 오류에 50ms, 스로틀링에 1,000ms이고, DynamoDB 클라이언트는 일시적 오류에 25ms를 씁니다. 이 2026년 동작은 기본값이 되기 전까지 AWS_NEW_RETRIES_2026=true로 켜야 합니다.",
      sourceLabel: "AWS SDKs and Tools Reference Guide: Retry behavior",
      sourceUrl: "https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html",
    },
    {
      title: "Google Cloud Storage 클라이언트 라이브러리",
      scenario:
        "GCS 라이브러리는 1초부터 두 배씩 늘립니다. 문서에 기본값이 나온 라이브러리는 모두 처음 간격 1초, 배수 2를 씁니다. 최대 간격과 전체 기한은 언어마다 다릅니다. Python은 최대 60초에 기한 120초, Java는 최대 32초에 전체 50초입니다.",
      sourceLabel: "Google Cloud Storage docs: Retry strategy",
      sourceUrl: "https://docs.cloud.google.com/storage/docs/retry-strategy",
    },
    {
      title: "gRPC retryPolicy",
      scenario:
        "gRPC는 서비스 설정만으로 재시도 간격을 정합니다. retryPolicy에 initialBackoff, maxBackoff, backoffMultiplier를 적으면 클라이언트 라이브러리가 간격을 계산합니다. 이 페이지의 설정을 grpc-go v1.85.0에 넣고 항상 UNAVAILABLE인 서버로 호출 5번을 재 보니 간격이 100, 200, 400, 500ms 상한의 0.8배에서 1.2배 사이였습니다.",
      sourceLabel: "gRFC A6: gRPC Retry Design",
      sourceUrl: "https://github.com/grpc/proposal/blob/master/A6-client-retries.md",
    },
  ],
  alternatives: [
    {
      name: "지터",
      slug: "jitter",
      reason:
        "같은 순간 실패한 클라이언트가 같은 시각에 다시 몰릴 때. 간격에 무작위 값을 섞어 재시도를 흩습니다.",
    },
    {
      name: "재시도 예산",
      slug: "retry-budget",
      reason:
        "과부하가 길게 이어질 때. 간격을 늘리는 대신 전체 요청 대비 재시도 비율에 상한을 둡니다.",
    },
    {
      name: "Retry-After 헤더",
      reason:
        "서버가 회복 시점을 알 때. 클라이언트가 계산한 간격 대신 서버가 알려 준 시각 이후에 다시 보냅니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "무엇을, 몇 번, 어느 층에서 재시도할지 정할 때. 백오프는 그중 재시도 사이 간격만 정합니다.",
    },
  ],
};
