import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/retry-storm.tsv
export const guide: PatternGuide = {
  whenToUse: [
    "장애 중에 백엔드로 들어오는 요청 수가 사용자 트래픽보다 훨씬 빠르게 늘고, 재시도 수 그래프가 함께 오를 때. Google SRE 책은 장애 중에는 재시도 그래프가 원인을 키우는 쪽이 아니라 증상으로 오해될 수 있다고 말합니다",
    "배포를 되돌리거나 네트워크가 돌아오는 등 계기가 사라졌는데도 타임아웃과 과부하가 계속될 때",
    "브라우저 코드, 프론트엔드, 백엔드, DB 클라이언트처럼 호출 경로의 여러 층이 각자 재시도 설정을 가지고 있을 때",
    "서로 모르는 클라이언트가 많고 각자 요청을 보내는데 과부하가 오래 이어질 때. 클라이언트마다 백오프해도 서버로 들어오는 일의 양은 줄지 않습니다",
  ],
  whenNotToUse: [
    "재시도를 모두 꺼도 사용자 트래픽만으로 용량을 넘는 경우. 재시도 폭주가 아니라 단순 과부하이며, 용량을 늘리거나 부하를 차단해야 합니다",
    "같은 계기(캐시 만료, 재시작, 정각 배치)로 많은 클라이언트가 한꺼번에 몰리지만 요청 수 자체는 늘지 않는 경우. 썬더링 허드에 가깝습니다",
    "일시적인 실패 몇 건을 재시도로 감추는 평소 상황. Slack은 일시적 실패에는 바로 재시도하는 것이 사용자 영향을 피하는 가장 좋은 방법이라고 적었습니다",
  ],
  tradeoffs: [
    "증폭은 층마다 곱해집니다. 각 층이 maxAttempts번 시도하고 모든 시도가 실패하면, n층 아래 백엔드에는 요청 하나당 maxAttempts의 n제곱만큼 시도가 갑니다. Google SRE 책은 세 층이 저마다 3번 재시도(4번 시도)하면 사용자 동작 하나가 DB에 64번(4의 3제곱) 시도가 된다고 하고, AWS Builders' Library는 5층 호출 스택에서 층마다 3번씩 시도하면 DB 부하가 243배(3의 5제곱)가 된다고 합니다.",
    "재시도는 한 층에서만 합니다. Google SRE 책은 요청을 거절한 층의 바로 위 층에서만 재시도하고, 과부하로 거절할 때는 재시도하지 말라는 오류를 돌려주라고 권합니다. AWS Builders' Library도 비용이 낮은 컨트롤 플레인과 데이터 플레인 작업에서는 스택의 한 지점에서만 재시도하는 것을 모범 사례로 듭니다.",
    "지수 백오프와 지터는 재시도를 시간에 퍼뜨릴 뿐 재시도 수를 줄이지 않습니다. Marc Brooker는 과부하가 오래 이어지고 많은 클라이언트가 각자 일을 보내는 시스템에서는 클라이언트별 백오프가 서버로 가는 일의 양을 줄이지 못한다고 설명합니다. 짧은 스파이크에는 백오프가 도움이 됩니다. Slack도 2022년 장애에서 백오프와 지터를 쓰는데도 자동 재시도가 부하를 보탰다고 적었습니다. 시뮬레이션에서 백오프만 켜면 장애 뒤에도 과부하가 계속됩니다.",
    "재시도 예산은 재시도의 비율에 상한을 둡니다. Google은 요청당 최대 3번 시도에 더해 클라이언트별 재시도 비율을 10% 아래로 묶어, 증폭을 3배 가까이에서 1.1배 정도로 줄였다고 설명합니다. gRPC의 retryThrottling은 토큰으로 같은 일을 합니다. 실패한 시도마다 토큰 1개를 쓰고 성공한 호출마다 tokenRatio만큼 돌려받으며, 토큰이 maxTokens의 절반 이하이면 재시도하지 않습니다. 토큰은 서버 이름별로 셉니다.",
    "재시도가 장애를 스스로 유지하는 되먹임이 될 수 있습니다. Bronson 등(HotOS 2021)은 계기가 사라져도 나쁜 상태가 이어지는 장애를 준안정 장애라 부르고, 재시도를 가장 흔한 유지 요인으로 꼽습니다. 다만 모든 재시도 폭주가 준안정 장애는 아닙니다. 재시도로 불어난 부하까지 용량 안에 들어오면 계기가 사라질 때 함께 회복합니다. 빠져나오려면 부하를 크게 줄이거나 재시도 정책을 바꿔야 합니다.",
    "버려진 일도 부하입니다. 클라이언트가 타임아웃으로 포기한 요청을 서버가 그대로 처리하면 처리량은 남아도 쓸모 있는 처리량(goodput)은 0에 가까워집니다. Bronson 등은 재시도 요청에 낮은 우선순위를 주거나 과부하 때 LIFO로 바꾸는 방법을 듭니다.",
    "gRPC를 쓴다면 제품 동작을 확인합니다. maxAttempts는 5를 넘으면 5로 취급하고, 호출 데드라인 하나가 모든 시도에 걸리며 시도별 타임아웃은 retryPolicy에 없습니다. gRFC A6와 grpc-go는 계산한 백오프에 0.8에서 1.2 사이 값을 곱하는 지터를 씁니다. 이 페이지의 TypeScript, Go 예제는 AWS가 설명한 full jitter(0부터 상한 사이 임의 값)를 씁니다.",
    "시뮬레이션은 단순화한 모델입니다. 백엔드 바로 위 층만 시도마다 1초 타임아웃을 두고, 그 위 층들은 아래 층의 결과를 기다립니다. 백엔드는 초당 100건을 들어온 순서대로 처리하고 대기열이 200건을 넘으면 바로 거절합니다.",
  ],
  cases: [
    {
      title: "Amazon DynamoDB, 2015년 9월 us-east-1",
      scenario:
        "네트워크 문제 뒤 많은 스토리지 서버가 메타데이터 서비스에 멤버십 정보를 한꺼번에 요청했고, 응답이 시간 제한을 넘자 스스로 요청을 받지 않는 상태가 되어 계속 재시도했습니다. 재시도가 메타데이터 서비스의 높은 부하를 유지했고, AWS가 메타데이터 서비스로 가는 요청을 멈춘 뒤에야 재시도가 줄어 용량을 늘릴 수 있었습니다.",
      sourceLabel:
        "AWS: Summary of the Amazon DynamoDB Service Disruption and Related Impacts in the US-East Region",
      sourceUrl: "https://aws.amazon.com/message/5467D2/",
    },
    {
      title: "AWS 내부 네트워크, 2021년 12월 us-east-1",
      scenario:
        "한 서비스의 용량을 늘리는 자동 작업이 내부 네트워크의 많은 클라이언트에서 예상치 못한 동작을 일으켜 연결이 급증했고, 지연과 오류가 늘자 연결 시도와 재시도가 더 늘어 혼잡이 이어졌습니다. 클라이언트에 백오프 동작이 있었지만 숨어 있던 문제로 이번에는 충분히 물러나지 못했습니다.",
      sourceLabel:
        "AWS: Summary of the AWS Service Event in the Northern Virginia (US-EAST-1) Region",
      sourceUrl: "https://aws.amazon.com/message/12721/",
    },
    {
      title: "Slack, 2022년 2월 22일",
      scenario:
        "캐시가 비면서 DB 쿼리가 몰려 타임아웃이 나는 연쇄 장애에서, 계기가 된 작업을 멈춘 뒤에도 시스템이 돌아오지 않았습니다. 클라이언트는 지수 백오프와 지터로 재시도했지만 자동 재시도가 여전히 부하를 보탰다고 적었습니다.",
      sourceLabel: "Slack Engineering: Slack's Incident on 2-22-22",
      sourceUrl: "https://slack.engineering/slacks-incident-on-2-22-22/",
    },
    {
      title: "Amazon EC2 DWFM, 2025년 10월 us-east-1",
      scenario:
        "DynamoDB가 돌아온 뒤 EC2의 DWFM이 많은 물리 서버와 임대(lease)를 다시 맺으려 했지만, 작업이 시간 제한 안에 끝나지 못하고 다시 시도하는 작업이 대기열에 쌓여 혼잡 붕괴에 빠졌습니다. 들어오는 작업을 조절하고 호스트를 재시작해 대기열을 비운 뒤에야 회복했습니다.",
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
        "재시도 비율에 상한을 둬, 장애 중에도 백엔드 부하가 몇 배로 불어나지 않게 합니다. 시뮬레이션에서 장애 뒤 회복을 만드는 장치입니다.",
    },
    {
      name: "지수 백오프",
      slug: "exponential-backoff",
      reason:
        "재시도 간격을 늘리고 지터로 흩어 한순간에 몰리는 재시도를 줄입니다. 재시도 총량은 줄이지 않으므로 예산과 함께 씁니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "실패가 이어지면 호출을 보내지 않고 바로 실패시켜, 장애 중인 서버로 가는 시도와 재시도를 함께 멈춥니다.",
    },
    {
      name: "클라이언트 적응형 스로틀링",
      slug: "adaptive-throttling",
      reason:
        "클라이언트가 최근 요청 수와 받아들여진 수를 비교해, 거절이 늘면 계산한 확률에 따라 일부 요청을 서버에 보내기 전에 스스로 버립니다.",
    },
    {
      name: "Retry-After 헤더",
      slug: "retry-after",
      reason:
        "서버가 503이나 429 응답에 언제 다시 시도할지 알려 줍니다. gRPC에서는 grpc-retry-pushback-ms 메타데이터가 같은 일을 합니다.",
    },
  ],
};
