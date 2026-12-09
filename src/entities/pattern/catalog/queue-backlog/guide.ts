import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/queue-backlog.tsv
// RabbitMQ 동작과 rabbitmq-definitions.json은 research/verify/queue-backlog/run.sh가
// rabbitmq:4.1(4.1.8)에서 확인합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "몰림이나 장애가 끝났는데 큐 지연이 내려오지 않을 때. AWS Builders' Library는 도착률이 처리율을 넘으면 지연이 계속 늘고, 적체를 처리해 빠른 모드로 돌아오기까지 오래 걸린다고 설명합니다. 운영자가 대응하기까지 30분 동안 소비자가 처리할 수 있는 양의 10배가 쌓였다면, 적체를 처리하고 회복하는 데 300분이 걸린다는 예도 듭니다.",
    "큐에서 기다린 메시지의 나이가 늘 때. AWS는 생산자가 보는 지연보다 큐에 있는 메시지의 나이를 재는 데 집중합니다. SQS는 메시지가 큐에 들어온 시각을 주므로, 꺼낼 때마다 얼마나 밀렸는지 지표로 남길 수 있습니다.",
    "처리한 결과를 쓸 곳이 이미 없을 때. AWS는 적체 때문에 일이 결과를 쓸 수 없을 만큼 늦게 끝날 수 있다고 말합니다. Facebook은 큐가 길면 맨 앞 요청을 보낸 사용자가 이미 그 동작을 포기했을 수 있다고 설명합니다.",
    "평소 이용률이 1에 가까울 때. 작은 흔들림에도 대기가 크게 늘어납니다. Marc Brooker는 M/M/1 큐의 평균 메시지 수가 ρ / (1 - ρ)라서 ρ가 0.5면 1, 0.99면 99라고 설명합니다.",
  ],
  whenNotToUse: [
    "평균 도착률이 처리율보다 계속 클 때. 회복이 느린 것이 아니라 회복하지 않습니다. Azure Architecture Center는 생산자의 평균 속도가 소비자보다 빠르면 큐가 계속 커지고 지연이 늘어난다고 말합니다. 소비자를 늘리거나 생산자 쪽에서 일을 덜어야 합니다.",
    "메시지 하나가 계속 실패해 소비가 멈출 때. 독 메시지 문제입니다. 적체는 그 결과이고, 실패하는 메시지를 빼내는 것이 먼저입니다.",
    "예상된 작은 적체일 때. AWS는 적체가 어떤 메시지에는 예상되는 일이고 괜찮다고 말합니다. AWS IoT에서는 기기가 오프라인이거나 메시지를 천천히 읽어 생기는 적체를 시스템 전체의 적체와 구분하려고 첫 시도의 나이만 따로 잽니다.",
  ],
  cases: [
    {
      title: "GitHub, 2018년 10월 21일",
      scenario:
        "DB 복구 뒤 쌓인 웹훅을 처리하다 TTL을 넘긴 메시지가 버려졌습니다. 데이터를 지키려고 웹훅 전달과 GitHub Pages 빌드를 멈추자 웹훅 이벤트 500만 건 넘게, Pages 빌드 8만 건이 쌓였습니다. 처리를 다시 켜자 내부 TTL을 넘긴 웹훅 페이로드 약 20만 건이 버려졌고, GitHub는 처리를 멈추고 TTL을 늘렸습니다. 적체를 모두 처리한 다음 날 23:03 UTC에 상태를 정상으로 바꿨습니다.",
      sourceLabel: "GitHub Blog: October 21 post-incident analysis",
      sourceUrl: "https://blog.github.com/news-insights/company-news/oct21-post-incident-analysis/",
    },
    {
      title: "AWS Lambda, 2023년 6월 13일 us-east-1",
      scenario:
        "동기 호출이 회복한 뒤에도 비동기 적체 처리에 약 2시간이 더 걸렸습니다. 한 셀에서 실행 환경을 만들지 못하는 동안 비동기와 스트리밍 이벤트 소스의 적체가 늘었습니다. 동기 호출은 오후 1시 45분(PDT)에 회복했고, 비동기 이벤트 적체는 오후 3시 37분까지 처리했습니다.",
      sourceLabel:
        "AWS: Summary of the AWS Service Event in the Northern Virginia (US-EAST-1) Region (June 13, 2023)",
      sourceUrl: "https://aws.amazon.com/message/061323/",
    },
    {
      title: "Amazon EC2 DWFM, 2025년 10월 us-east-1",
      scenario:
        "시간 안에 끝나지 못한 작업이 다시 큐에 쌓여 혼잡 붕괴에 빠졌습니다. DynamoDB가 돌아온 뒤 DWFM이 많은 물리 서버와 임대를 다시 맺으려 했지만, 작업이 시간 제한 안에 끝나지 못하고 다시 시도하는 작업이 큐에 쌓였습니다. 들어오는 작업을 조절하고 호스트를 골라 재시작해 큐를 비운 뒤에야 처리 시간이 줄었습니다.",
      sourceLabel:
        "AWS: Summary of the Amazon DynamoDB Service Disruption in the Northern Virginia (US-EAST-1) Region",
      sourceUrl: "https://aws.amazon.com/message/101925/",
    },
  ],
  alternatives: [
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "처리 한도를 넘는 요청을 큐에 넣지 않고 일찍 거절합니다. 적체가 쌓이기 전에 막습니다.",
    },
    {
      name: "배압",
      slug: "backpressure",
      reason:
        "소비자가 감당할 만큼만 받도록 생산자의 속도를 늦춥니다. 생산자를 늦출 수 있을 때 씁니다.",
    },
    {
      name: "수평 파드 오토스케일러",
      slug: "horizontal-pod-autoscaler",
      reason:
        "지표를 보고 소비자 파드 수를 늘립니다. 외부 지표를 목표값과 비교할 수 있어, 남는 처리 여력을 키워 회복을 앞당깁니다.",
    },
    {
      name: "리틀의 법칙",
      slug: "littles-law",
      reason:
        "큐 길이와 대기 시간의 관계를 줍니다. 시스템 안 평균 메시지 수를 평균 도착률로 나누면 평균 체류 시간이 나옵니다(W = L / λ).",
    },
    {
      name: "준안정 장애",
      slug: "metastable-failure",
      reason:
        "적체가 만든 늦은 처리와 재시도가 되먹임이 되면, 계기가 끝나도 과부하가 이어집니다. 그 되먹임을 다룹니다.",
    },
    {
      name: "독 메시지",
      slug: "poison-message",
      reason: "계속 실패하는 메시지가 소비를 막아 뒤 메시지가 쌓입니다. 적체의 흔한 원인입니다.",
    },
  ],
};
