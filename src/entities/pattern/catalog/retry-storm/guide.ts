import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/retry-storm.tsv
export const guide: PatternGuide = {
  whenToUse: [
    "장애 중 백엔드 요청이 사용자 트래픽보다 빠르게 늡니다. 재시도 그래프도 함께 오릅니다. Google SRE 책은 이 그래프가 원인을 키우는 요인이 아니라 증상으로 오해되기 쉽다고 말합니다.",
    "계기가 사라졌는데도 재시도가 과부하를 이어 갑니다. 배포 롤백이나 네트워크 복구 뒤에도 재시도 그래프가 내려오지 않는 경우입니다. 재시도 말고 다른 되먹임까지 넓게 보려면 준안정 장애 항목을 봅니다.",
    "호출 경로의 여러 층이 각자 재시도합니다. 브라우저 코드, 프론트엔드, 백엔드, DB 클라이언트가 그 예입니다.",
    "많은 클라이언트가 긴 과부하 중에도 각자 요청을 보냅니다. 클라이언트끼리는 서로의 상태를 모릅니다.",
  ],
  whenNotToUse: [
    "재시도를 모두 꺼도 용량을 넘으면 단순 과부하입니다. 사용자 트래픽만으로 용량을 넘는 경우이므로 용량을 늘리거나 부하를 차단합니다.",
    "요청 수는 그대로이고 한순간에 몰리기만 합니다. 같은 계기(캐시 만료, 재시작, 정각 배치)로 클라이언트가 한꺼번에 오는 경우로, 썬더링 허드에 가깝습니다.",
    "평소의 일시적 실패 몇 건을 재시도로 감춥니다. Slack은 일시적 실패에는 바로 재시도하는 것이 사용자 영향을 피하는 가장 좋은 방법이라고 했습니다",
  ],
  tradeoffs: [
    "증폭은 층마다 곱해집니다. 층마다 maxAttempts번 시도하고 모두 실패하면 n층 아래 백엔드에는 요청당 maxAttempts의 n제곱만큼 시도가 갑니다. Google SRE 책의 예에서는 세 층이 3번씩 재시도(4번 시도)해 사용자 동작 하나가 DB에 64번(4의 3제곱) 갑니다. AWS Builders' Library의 예에서는 5층 스택이 층마다 3번 시도해 DB 부하가 243배(3의 5제곱)가 됩니다.",
    "재시도는 한 층에서만 합니다. Google SRE 책은 거절한 층의 바로 위 층에서만 재시도하고, 과부하 거절에는 재시도하지 말라는 오류를 돌려주라고 권합니다. AWS Builders' Library도 비용이 낮은 컨트롤 플레인과 데이터 플레인 작업은 스택의 한 지점에서만 재시도하라고 권합니다.",
    "백오프와 지터는 재시도 수를 줄이지 않습니다. 지수 백오프와 지터는 재시도를 시간에 퍼뜨릴 뿐입니다. Marc Brooker는 짧은 스파이크에는 백오프가 도움이 되지만, 많은 클라이언트가 각자 일을 보내는 긴 과부하에서는 서버로 가는 일이 줄지 않는다고 설명합니다. 시뮬레이션에서도 백오프만 켜면 장애 뒤 과부하가 이어집니다.",
    "재시도 예산은 재시도 비율에 상한을 둡니다. Google은 요청당 최대 3번 시도에 클라이언트별 재시도 비율 10% 미만을 더해 증폭을 3배 가까이에서 1.1배 정도로 줄였습니다. gRPC retryThrottling은 토큰으로 같은 일을 합니다. 실패한 시도마다 토큰 1개를 쓰고 성공한 호출마다 tokenRatio만큼 돌려받으며, 토큰이 maxTokens의 절반 이하면 재시도하지 않습니다. 토큰은 서버 이름별로 셉니다.",
    "재시도는 장애를 스스로 유지하는 되먹임이 될 수 있습니다. Bronson 등(HotOS 2021)은 계기가 사라져도 나쁜 상태가 이어지는 장애를 준안정 장애라 부르고, 재시도를 가장 흔한 유지 요인 중 하나로 꼽습니다. 불어난 부하까지 용량 안이면 계기가 사라질 때 회복하므로, 모든 재시도 폭주가 준안정 장애는 아닙니다. 빠져나오려면 부하를 크게 줄이거나 재시도 정책을 바꿔야 합니다.",
    "버려진 일도 부하입니다. 클라이언트가 타임아웃으로 포기한 요청을 서버가 계속 처리하면 쓸모 있는 처리량(goodput)이 0에 가까워집니다. Bronson 등은 재시도 요청에 낮은 우선순위를 주거나 과부하 때 LIFO로 바꾸는 방법을 듭니다.",
    "gRPC는 시도 수를 5로 제한하고 데드라인을 모든 시도에 겁니다. maxAttempts가 5를 넘으면 5로 취급하고, 호출 데드라인 하나가 모든 시도에 걸리며, retryPolicy에 시도별 타임아웃이 없습니다. gRFC A6와 grpc-go는 계산한 백오프에 0.8에서 1.2 사이 값을 곱하는 지터를 씁니다. 이 페이지의 TypeScript, Go 예제는 AWS가 설명한 full jitter(0부터 상한 사이 임의 값)를 씁니다.",
    "시뮬레이션은 단순화한 모델입니다. 백엔드 바로 위 층만 시도마다 1초 타임아웃을 두고, 그 위 층은 아래 층 결과를 기다립니다. 백엔드는 초당 100건을 도착 순서대로 처리하고 대기열이 200건을 넘으면 바로 거절합니다.",
  ],
  cases: [
    {
      title: "Amazon DynamoDB, 2015년 9월 us-east-1",
      scenario:
        "스토리지 서버의 재시도가 메타데이터 서비스 부하를 유지했습니다. 네트워크 문제 뒤 많은 스토리지 서버가 메타데이터 서비스에 멤버십 정보를 한꺼번에 요청했습니다. 응답이 시간 제한을 넘자 서버들은 스스로 요청 처리를 멈추고 계속 재시도해 부하를 높게 유지했습니다. AWS가 메타데이터 서비스로 가는 요청을 멈추고서야 재시도가 줄어 용량을 늘릴 수 있었습니다.",
      sourceLabel:
        "AWS: Summary of the Amazon DynamoDB Service Disruption and Related Impacts in the US-East Region",
      sourceUrl: "https://aws.amazon.com/message/5467D2/",
    },
    {
      title: "AWS 내부 네트워크, 2021년 12월 us-east-1",
      scenario:
        "연결 시도와 재시도가 내부 네트워크 혼잡을 이어 갔습니다. 한 서비스의 용량을 늘리는 자동 작업이 내부 네트워크의 많은 클라이언트에서 예상치 못한 동작을 일으켜 연결이 급증했습니다. 늘어난 지연과 오류가 연결 시도와 재시도를 더 늘려 혼잡이 이어졌습니다. 클라이언트에 백오프가 있었지만 숨어 있던 문제로 충분히 물러나지 못했습니다.",
      sourceLabel:
        "AWS: Summary of the AWS Service Event in the Northern Virginia (US-EAST-1) Region",
      sourceUrl: "https://aws.amazon.com/message/12721/",
    },
    {
      title: "Slack, 2022년 2월 22일",
      scenario:
        "백오프와 지터가 있어도 자동 재시도가 부하를 보탰습니다. 캐시가 비어 DB 쿼리가 몰리고 타임아웃이 나는 연쇄 장애가, 계기가 된 작업을 멈춘 뒤에도 이어졌습니다. Slack은 클라이언트가 지수 백오프와 지터로 재시도했지만, 자동 재시도가 여전히 부하를 보탰다고 적었습니다.",
      sourceLabel: "Slack Engineering: Slack's Incident on 2-22-22",
      sourceUrl: "https://slack.engineering/slacks-incident-on-2-22-22/",
    },
    {
      title: "Amazon EC2 DWFM, 2025년 10월 us-east-1",
      scenario:
        "쌓인 재시도 작업이 혼잡 붕괴를 만들었습니다. DynamoDB가 돌아온 뒤 EC2의 DWFM이 많은 물리 서버와 임대(lease)를 다시 맺으려 했지만, 작업이 시간 제한 안에 끝나지 못하고 재시도 작업이 대기열에 쌓여 혼잡 붕괴에 빠졌습니다. 들어오는 작업을 조절하고 호스트를 재시작해 대기열을 비운 뒤에야 회복했습니다.",
      sourceLabel:
        "AWS: Summary of the Amazon DynamoDB Service Disruption in the Northern Virginia (US-EAST-1) Region",
      sourceUrl: "https://aws.amazon.com/message/101925/",
    },
  ],
  alternatives: [
    {
      name: "재시도 예산",
      slug: "retry-budget",
      reason:
        "재시도 비율에 상한을 둡니다. 장애 중 백엔드 부하가 몇 배로 불지 않게 합니다. 시뮬레이션에서 회복을 만드는 장치입니다.",
    },
    {
      name: "지수 백오프",
      slug: "exponential-backoff",
      reason:
        "간격을 늘리고 지터로 흩습니다. 한순간에 몰리는 재시도가 줄어듭니다. 총량은 그대로라 예산과 함께 씁니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "실패가 이어지면 호출 없이 바로 실패시킵니다. 장애 중인 서버로 가는 시도와 재시도가 함께 멈춥니다.",
    },
    {
      name: "클라이언트 적응형 스로틀링",
      slug: "adaptive-throttling",
      reason:
        "거절이 늘면 클라이언트가 보내기 전에 일부 요청을 버립니다. 최근 요청 수와 수락 수를 비교해 버릴 확률을 계산합니다.",
    },
    {
      name: "Retry-After 헤더",
      slug: "retry-after",
      reason:
        "서버가 재시도 시점을 알립니다. 503이나 429 응답에 담아 보냅니다. gRPC에서는 grpc-retry-pushback-ms 메타데이터가 같은 일을 합니다.",
    },
  ],
};
