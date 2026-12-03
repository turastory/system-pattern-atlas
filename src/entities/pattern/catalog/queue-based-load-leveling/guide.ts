import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/queue-based-load-leveling.tsv
// RabbitMQ 설정은 research/verify/queue-based-load-leveling/run.sh가 rabbitmq:4.1(4.1.8)에
// import_definitions로 넣고, 퍼블리셔 확인으로 ack와 nack을 기록했습니다.
export const guide: PatternGuide = {
  whenToUse: [
    "가끔 오는 몰림을 하위 서비스가 감당하지 못할 때. 큐가 몰림을 받아 두고 서비스는 자기 속도로 꺼냅니다. Azure Architecture Center는 몰린 요청이 서비스를 과부하시켜 시간 초과나 실패를 낸다고 설명합니다. 이 시뮬레이션(용량 40/s, 2초 동안 80/s)에서 바로 호출하면 80건이 실패하고, 큐를 두면 실패 없이 가장 오래 기다린 메시지가 2초를 기다립니다.",
    "요청 받기와 처리 속도를 떼어 놓아야 할 때. 서비스가 느리거나 멈춰도 태스크는 큐에 넣고 계속 갑니다. 서비스는 최대 부하가 아니라 평균 부하에 맞춘 인스턴스로 충분합니다.",
    "하위 저장소에 들어가는 속도를 일정하게 지켜야 할 때. 큐에서 꺼내는 쪽이 속도를 정합니다. Slack은 Redis 작업 큐 앞에 Kafka를 두고, 중계 서비스가 Consul에 정한 속도 제한을 지키며 Redis에 씁니다. AWS Lambda는 SQS 이벤트 소스마다 최대 동시 실행 수를 2에서 1,000 사이로 정할 수 있습니다.",
  ],
  whenNotToUse: [
    "호출자가 낮은 지연의 동기 응답을 받아야 할 때. 큐는 한 방향 통신입니다. 응답이 필요하면 돌려줄 길을 따로 만들어야 하고, 대기 시간만큼 응답이 늦어집니다.",
    "평균 부하가 처리 용량보다 클 때. 큐는 줄지 않고 쌓이기만 합니다. Azure Architecture Center는 생산자의 평균 속도가 소비자보다 빠르면 큐가 계속 커지고 지연이 늘어난다고 말합니다. 소비자를 늘리거나 생산자 쪽에서 일을 덜어야 합니다. 이 시뮬레이션에서 초당 60건이 40건 용량에 이어지면 9초 뒤 큐는 179건입니다.",
    "부하가 낮고 일정할 때. 큐를 더해 얻는 것이 적습니다. 큐 운영, 중복 전달 처리, 실패 메시지 처리라는 비용만 늘어납니다.",
  ],
  cases: [
    {
      title: "Slack: Redis 작업 큐 앞에 둔 Kafka",
      scenario:
        "데이터베이스가 느려진 사이 Redis 작업 큐의 적체가 최대 메모리에 닿아 새 작업을 넣지 못했습니다. 작업을 꺼낼 때도 메모리가 필요해 데이터베이스 문제가 풀린 뒤에도 큐가 멈췄습니다. Slack은 Redis 앞에 Kafka를 두고, JQRelay가 Consul에 정한 속도 제한을 지키며 Kafka에서 Redis로 작업을 옮기게 했습니다. 적체가 쌓이면 이 속도를 꺼내는 속도에 맞추거나 Redis로 넣기를 멈춥니다.",
      sourceLabel: "Slack Engineering: Scaling Slack's Job Queue",
      sourceUrl: "https://slack.engineering/scaling-slacks-job-queue/",
    },
    {
      title: "AWS: SQS 인스턴스당 적체로 Auto Scaling",
      scenario:
        "이미지 변환 작업을 SQS 큐에 넣고 EC2 Auto Scaling 그룹이 꺼내 처리합니다. 큐 길이만 보면 인스턴스 수를 반영하지 못해 큐가 비는 동안 필요보다 많이 늘릴 수 있습니다. 인스턴스당 적체를 목표 추적 지표로 쓰고, 목표는 허용 지연을 메시지 하나의 처리 시간으로 나눈 값입니다.",
      sourceLabel: "Amazon EC2 Auto Scaling: Scaling policy based on Amazon SQS",
      sourceUrl: "https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-using-sqs-queue.html",
    },
    {
      title: "AWS Lambda: SQS 이벤트 소스의 최대 동시 실행",
      scenario:
        "SQS 큐를 Lambda 함수가 소비합니다. 기본 모드에서 Lambda는 표준 큐에 메시지가 있으면 분당 최대 300개씩 동시 실행을 늘리고, 이벤트 소스 하나는 최대 1,250개까지 동시에 실행합니다. 최대 동시 실행 수(2에서 1,000)를 정하면 한 큐가 함수의 동시 실행 몫을 다 쓰지 않게 막습니다.",
      sourceLabel: "AWS Lambda: Configuring scaling behavior for SQS event source mappings",
      sourceUrl: "https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-scaling.html",
    },
    {
      title: "Azure: Service Bus 큐와 Functions로 저장소 보호",
      scenario:
        "여러 웹 앱 인스턴스가 외부 저장소에 직접 쓰다 시간 초과와 제한을 겪습니다. 웹 앱은 Service Bus 큐에 메시지를 넣고, Azure Functions가 꺼내 저장소에 씁니다. Functions는 큐 적체에 따라 정한 범위 안에서 늘어나고, 트리거 동시성을 조정해 저장소를 보호합니다.",
      sourceLabel: "Azure Architecture Center: Queue-Based Load Leveling pattern",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling",
    },
  ],
  alternatives: [
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "넘치는 요청을 늦게 처리할 수 없을 때. 큐에 쌓는 대신 처리 한도를 넘는 요청을 바로 거절해 받은 요청의 응답 시간을 지킵니다.",
    },
    {
      name: "배압",
      slug: "backpressure",
      reason:
        "생산자를 늦출 수 있을 때. 받는 쪽이 감당할 만큼만 보내게 해 큐가 커질 일을 없앱니다. 상한 있는 큐가 가득 차면 생산자에게 거절을 돌려주는 것도 배압입니다.",
    },
    {
      name: "레이트 리밋",
      slug: "rate-limiting",
      reason: "호출자마다 정한 속도를 지키게 할 때. 큐 없이 상한을 넘는 요청을 바로 거절합니다.",
    },
    {
      name: "리키 버킷",
      slug: "leaky-bucket",
      reason:
        "별도 메시지 큐 없이 출력 속도를 고르게 만들 때. 요청을 작은 버퍼에 담아 일정한 속도로만 흘려보냅니다.",
    },
  ],
};
