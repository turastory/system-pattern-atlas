import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/poison-message.tsv
// Kafka Connect 동작과 orders-sink.properties는 research/verify/poison-message가 Kafka 4.1.1에서 확인합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "순서를 지키는 파티션에서는 뒤 메시지가 모두 멈춥니다. Kafka는 파티션마다 컨슈머 위치를 다음에 읽을 오프셋 하나로만 기억합니다. 실패한 레코드를 건너뛰지 않는 한 위치가 그 앞에 머물고, 뒤에 들어온 레코드는 처리되지 않은 채 쌓입니다. 이 시뮬레이션에서 errors.tolerance=none이면 o-3에서 태스크가 FAILED가 되고, 컨슈머 지연이 단계마다 1씩 늘어 16단계에 14가 됩니다.",
    '재시작해도 같은 자리에서 다시 실패합니다. Kafka Connect는 errors.tolerance=none(기본값)이면 오류 하나로 태스크를 바로 실패시킵니다. Kafka Connect 4.1.1에서 세 번째 레코드가 깨진 JSON인 토픽을 읽게 하자 태스크가 "Tolerance exceeded in error handler"로 FAILED가 됐습니다. REST API로 태스크를 재시작해도 같은 오프셋에서 다시 FAILED가 됐습니다.',
    "다시 넣은 메시지가 끝없이 돌아오며 자원을 씁니다. RabbitMQ는 requeue한 메시지를 가능하면 큐의 원래 자리에 다시 넣습니다. 문서는 모든 컨슈머가 requeue하면 requeue와 재전달이 반복되어 네트워크 대역폭과 CPU를 쓴다고 경고합니다. 클래식 큐에는 독 메시지 처리 기능이 없고, 쿼럼 큐는 실패한 전달 횟수를 delivery-limit과 비교합니다.",
    "건너뛰는 기본값이 독 메시지를 로그만 남기고 버리기도 합니다. Spring Kafka의 DefaultErrorHandler는 기본으로 FixedBackOff(0L, 9), 즉 10번 실패한 레코드를 ERROR 로그로 남기고 넘어갑니다. Kafka Connect에서 errors.tolerance=all만 켜면 실패한 레코드는 기록 없이 빠집니다. 이 시뮬레이션에서 errors.tolerance=all만 켜면 o-3이 sink에도 로그에도 남지 않습니다.",
  ],
  whenNotToUse: [
    "모든 메시지가 실패하면 하류 장애입니다. DB나 외부 API가 내려가면 정상 메시지도 같은 오류로 실패합니다. 이때 메시지를 건너뛰거나 옮기면 정상 메시지까지 흐름에서 빠집니다. 재시도 간격을 늘리거나 서킷 브레이커로 소비를 멈춥니다.",
    "몇 번 만에 성공하는 메시지는 일시적 실패입니다. 시도 횟수 기준은 일시적 실패가 풀릴 만큼 넉넉하게 둡니다. Spring Kafka는 DeserializationException, MessageConversionException처럼 다시 받아도 풀리지 않을 예외만 첫 실패에 바로 복구기로 넘깁니다.",
    "성공한 메시지가 다시 오는 것은 중복 처리입니다. 독 메시지는 처리가 실패하며 반복되는 경우입니다. 성공한 처리가 한 번 더 일어나는 문제는 중복 처리(duplicate-processing) 항목에서 다룹니다.",
  ],
  tradeoffs: [
    "시도 횟수를 어디서 셀지 정합니다. SQS는 redrive policy의 maxReceiveCount, RabbitMQ 쿼럼 큐는 delivery-limit(4.0부터 기본 20, -1이면 해제)으로 브로커가 셉니다. 쿼럼 큐는 한도를 넘긴 메시지를 dead-letter exchange가 있으면 옮기고 없으면 버립니다. 4.3부터는 AMQP 0.9.1의 basic.reject와 연결 끊김만 세고 basic.nack의 requeue는 세지 않으므로, 한도로 끊으려면 basic.reject로 돌려보냅니다. Kafka는 파티션마다 위치만 기억하므로 Spring Kafka의 FixedBackOff나 Kafka Connect의 errors.tolerance처럼 컨슈머 쪽 설정이 정합니다.",
    "건너뛸 때는 흔적을 남깁니다. Kafka Connect에서는 errors.log.enable과 errors.deadletterqueue.topic.name을 함께 켭니다. Kafka Connect 4.1.1에서 errors.deadletterqueue.context.headers.enable=true로 두자 DLQ 레코드에 원래 토픽, 파티션, 오프셋, 실패 단계(VALUE_CONVERTER), 예외 클래스가 __connect.errors.* 헤더로 붙었습니다. 싱크 커넥터의 오류 로그에는 errors.log.include.messages=true여도 레코드의 토픽, 파티션, 오프셋, 타임스탬프만 들어가고 키와 값은 들어가지 않습니다. 옮긴 메시지를 다루는 방법은 데드 레터 큐 항목에 있습니다.",
    "재시도로 풀리지 않는 예외는 첫 실패에 뺍니다. Spring Kafka는 역직렬화와 변환 예외를 기본으로 재시도하지 않습니다. 역직렬화 실패는 poll()이 돌아오기 전에 나서 Spring이 다룰 수 없습니다. ErrorHandlingDeserializer로 감싸면 실패한 레코드가 예외 헤더와 함께 리스너까지 오고, 오류 핸들러가 그 레코드를 DLT로 보낼 수 있습니다.",
    "errors.tolerance=none이어도 DLQ에는 사본을 씁니다. Kafka Connect 4.1.1에서 DLQ 토픽을 지정한 채 errors.tolerance=none으로 두자, 깨진 레코드를 DLQ에 쓴 다음 태스크가 FAILED가 됐습니다. 태스크를 재시작하자 같은 레코드의 사본이 하나 더 쌓였습니다. 4.1.1 소스의 RetryWithToleranceOperator는 실패한 레코드를 로그와 DLQ 리포터에 보낸 뒤 errors.tolerance를 판정합니다. DLQ 건수만 보고 독 메시지 수를 세면 재시작 횟수만큼 부풀려집니다.",
    "배치 하나가 실패하면 앞의 정상 레코드도 묶입니다. Kafka Connect는 poll로 받은 배치를 모두 변환한 뒤 커넥터에 넘깁니다. Kafka Connect 4.1.1에서 여섯 레코드가 한 배치로 왔을 때 세 번째 레코드의 실패로 앞의 두 레코드도 쓰이지 않았습니다. AWS Lambda의 BisectBatchOnFunctionError는 실패한 배치를 둘로 나눠 다시 시도해 나쁜 레코드를 가려냅니다.",
  ],
  cases: [
    {
      title: "Spring Kafka: 역직렬화할 수 없는 레코드",
      scenario:
        "역직렬화할 수 없는 레코드 하나에서 컨슈머가 끝없이 돌 수 있습니다. ING의 엔지니어가 쓴 이 글은 생산자가 직렬화 방식을 바꾸거나 다른 생산자가 같은 토픽에 쓰면 이런 레코드가 생긴다고 설명합니다. 오프셋이 앞으로 가지 않아 컨슈머가 같은 레코드를 매우 빠르게 반복해 읽고, 실패할 때마다 로그를 한 줄씩 남겨 수 GB의 로그로 디스크를 채울 수 있습니다. 글은 Spring Kafka의 ErrorHandlingDeserializer로 감싸고, 2.3부터는 DeadLetterPublishingRecoverer로 그 레코드를 dead letter topic에 보내라고 권합니다.",
      sourceLabel:
        "Confluent blog: Spring for Apache Kafka, Beyond the Basics: Can Your Kafka Consumers Handle a Poison Pill?",
      sourceUrl:
        "https://www.confluent.io/blog/spring-kafka-can-your-kafka-consumers-handle-a-poison-pill/",
    },
    {
      title: "AWS Lambda: Kinesis 샤드를 막는 레코드",
      scenario:
        "기본 설정의 Lambda는 실패한 배치를 만료 때까지 다시 시도합니다. 이벤트 소스 매핑의 MaximumRetryAttempts와 MaximumRecordAgeInSeconds가 기본 -1(무한)이라, AWS 문서는 기본 설정에서 나쁜 레코드 하나가 그 샤드의 처리를 최대 1주일 막을 수 있다고 합니다. 문서는 재시도 횟수와 레코드 최대 나이를 적당히 정하라고 권하고, 버린 레코드를 남기려면 on-failure destination을 붙입니다.",
      sourceLabel:
        "AWS Lambda docs: Retain discarded batch records for a Kinesis Data Streams event source",
      sourceUrl: "https://docs.aws.amazon.com/lambda/latest/dg/kinesis-on-failure-destination.html",
    },
    {
      title: "Azure Functions: 큐 트리거의 poison 큐",
      scenario:
        "같은 큐 메시지로 함수가 다섯 번 실패하면 런타임이 메시지를 따로 뺍니다. 첫 시도를 포함해 다섯 번 모두 실패하면 <원래 큐 이름>-poison 큐에 넣고, 직접 처리하려면 메시지의 dequeueCount를 봅니다. 실패한 메시지는 host.json의 visibilityTimeout(기본 0)만큼 뒤에 다시 보이므로, 기본값이면 바로 다시 처리됩니다.",
      sourceLabel: "Microsoft Learn: Azure Queue storage trigger for Azure Functions",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-storage-queue-trigger#poison-messages",
    },
  ],
  alternatives: [
    {
      name: "데드 레터 큐",
      slug: "dead-letter-queue",
      reason:
        "정해진 횟수만큼 실패한 메시지를 별도 큐로 옮깁니다. 뒤 메시지는 계속 흐르고, 옮긴 메시지는 원인을 고친 뒤 다시 처리합니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "일시적 실패를 다시 시도해 넘깁니다. 독 메시지에는 횟수 상한이 있어야 반복이 끝납니다.",
    },
    {
      name: "지수 백오프",
      slug: "exponential-backoff",
      reason:
        "재시도 사이 간격을 늘립니다. 하류 장애로 모든 메시지가 실패할 때 정상 메시지가 독 메시지로 오인되어 빠지는 일을 줄입니다.",
    },
    {
      name: "중복 처리",
      slug: "duplicate-processing",
      reason:
        "같은 메시지가 다시 오는 다른 장애입니다. 독 메시지는 실패가 반복되고, 중복 처리는 성공한 효과가 한 번 더 남습니다.",
    },
  ],
};
