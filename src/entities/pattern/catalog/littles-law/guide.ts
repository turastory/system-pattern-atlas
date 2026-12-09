import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/littles-law.tsv
// 실행 기록: research/verify/littles-law (go test 안의 httptest 서버, Go 1.26.0, promtool 3.5.0,
// Apple M4 Pro 한 대; evidence/verify/littles-law)
export const guide: PatternGuide = {
  origin:
    "John D. C. Little이 1961년 Operations Research 9(3)에 실은 논문 「A proof for the queuing formula: L = λW」에서 이름을 얻었습니다. Little은 2011년 회고에서 대기 이론 수업 중 자주 나오는 L = λW가 아주 일반적으로 보인다고 말하자 학생 Sid Hess가 일반적으로 증명하기 얼마나 어렵겠냐고 물었고, 그 질문이 논문이 됐다고 적습니다.",
  whenToUse: [
    "동시 요청 수, 처리량, 지연 가운데 둘을 알고 나머지를 구할 때. Little은 셋 가운데 둘을 알면 나머지를 바로 계산하는 것이 이 법칙의 가장 흔하고 가치 있는 쓰임이라고 씁니다. AWS Builders' Library도 초당 100건을 평균 100ms에 처리하는 서버가 평균 스레드 10개를 쓴다고 계산합니다.",
    "워커나 커넥션 풀 크기를 어림할 때. 초당 요청 수와 자원을 쥐는 시간의 곱이 평균적으로 바쁜 자원 수이고, 그보다 적은 풀은 따라가지 못합니다. 이 항목의 기록에서 초당 300건, 20ms 서버에 이용률 0.75로 정한 워커 8개는 p99 35.71ms였고, 곱과 같은 6개는 평균 체류 시간이 121.88ms로 늘었습니다.",
    "게이지 없이 평균 동시 요청 수를 구할 때. 지연 히스토그램 합계의 증가율은 요청마다 W초씩 더해지므로 λW입니다. 이 항목의 기록에서 5ms마다 읽은 동시 요청 게이지의 평균과 λW의 차이는 7개 실행 모두 2.1% 안이었습니다.",
    "세 지표가 서로 맞는지 확인할 때. Little은 이 법칙이 성립하는 시스템에서 L, λ, W를 하나의 일관된 방식으로 묶는다고 씁니다. 게이지 평균과 λW가 크게 어긋나면 큐가 자라고 있거나 두 지표가 요청의 다른 구간을 재고 있다는 뜻입니다.",
  ],
  whenNotToUse: [
    "도착이 처리 용량을 넘어 큐가 계속 자랄 때. 표본 경로 정리는 장기 평균 λ와 W가 존재하고 유한하다는 조건 위에 섭니다. 이 항목의 기록에서 워커 4개에 초당 300건을 보내자 처리는 초당 196.8건이었고, 앞 3초에 도착한 요청의 평균 체류 시간은 0.85초, 뒤 3초는 2.46초로 측정 구간에 따라 달라졌습니다.",
    "지연 분포나 꼬리 지연을 알고 싶을 때. L, λ, W는 모두 평균이고, 이 법칙은 평균끼리의 관계입니다. 이 항목의 기록에서 워커 8개에 초당 346건이 오자 평균 체류 시간은 28.99ms였지만 p99는 58.08ms였습니다.",
    "부하가 늘 때의 지연을 미리 내다볼 때. Little은 유한 구간에서 이 법칙이 정확히 맞는 것은 이미 일어난 표본 경로를 두고서이며, 예측이 아니라 측정의 일이라고 씁니다. 그가 인용한 Microsoft FAST Search Farm 부하 시험에서는 큐가 길어지자 서비스가 느려져 L이 가파르게 올랐고, 그는 이 효과가 이 법칙에서 나오지 않는 2차 효과라고 설명합니다.",
    "L과 λW를 서로 다른 기간에서 잴 때. 유한 구간 정리는 같은 구간 [0, T]의 평균끼리 성립합니다. 구간 끝에 아직 안에 있는 요청은 L에는 들어가지만 그 구간에 완료된 요청의 W에는 아직 들어가지 않습니다.",
  ],
  cases: [
    {
      title: "Microsoft FAST Search Farm: 측정한 지연에서 큐 길이 구하기",
      scenario:
        "Little은 2010년 11월 Intel 서버 구성을 대상으로 한 FAST Search Farm 부하 시험 결과를 인용합니다. 초당 요청 수를 올리자 평균 요청 수 L이 처음에는 거의 직선으로 오르다 가파르게 치솟았고, 초당 약 18건을 넘자 요청이 사실상 버려졌습니다. 측정한 것은 지연 W였고, L은 이 법칙으로 계산했습니다.",
      sourceLabel:
        "Little, Little's Law as Viewed on Its 50th Anniversary (Operations Research, 2011)",
      sourceUrl:
        "https://people.cs.umass.edu/~emery/classes/cmpsci691st/readings/OS/Littles-Law-50-Years-Later.pdf",
    },
    {
      title: "AWS Builders' Library: 지연이 뛰면 스레드가 같은 배수로 늘어나기",
      scenario:
        "AWS는 시스템의 동시성이 도착률과 요청당 평균 지연의 곱이라고 설명합니다. 초당 100건을 평균 100ms에 처리하는 서버는 평균 스레드 10개를 쓰고, 지연이 갑자기 10초로 뛰면 같은 도착률에 스레드 1,000개를 쓰게 됩니다.",
      sourceLabel: "AWS Builders' Library, Avoiding insurmountable queue backlogs",
      sourceUrl:
        "https://builder.aws.com/content/3EuRcgkTP1MI0c7zM8W6HL3WIqA/avoiding-insurmountable-queue-backlogs",
    },
    {
      title: "Netflix concurrency-limits: 평균 RPS와 지연으로 동시 처리 한도 잡기",
      scenario:
        "Netflix의 concurrency-limits는 동시 처리 한도를 이 법칙의 한도 = 평균 RPS × 평균 지연으로 설명합니다. 지연 측정으로 큐가 생기는 시점을 알아내고, 그에 맞춰 한도를 자동으로 조정합니다.",
      sourceLabel: "Netflix/concurrency-limits README",
      sourceUrl: "https://github.com/Netflix/concurrency-limits",
    },
  ],
  alternatives: [
    {
      name: "커넥션 풀링",
      slug: "connection-pooling",
      reason: "함께 씁니다. 필요한 풀 크기는 초당 요청 수와 연결을 쥐는 시간의 곱으로 어림합니다.",
    },
    {
      name: "큐 적체",
      slug: "queue-backlog",
      reason:
        "함께 봅니다. 큐 길이는 도착률과 대기 시간의 곱이라 처리가 밀리면 대기열과 지연이 함께 커집니다.",
    },
    {
      name: "커넥션 풀 고갈",
      slug: "connection-pool-exhaustion",
      reason:
        "함께 봅니다. 필요한 커넥션 수는 처리량과 쿼리 시간의 곱이라 쿼리가 느려지면 같은 트래픽에도 풀이 고갈됩니다.",
    },
    {
      name: "적응형 동시성 제한",
      slug: "adaptive-concurrency-limit",
      reason:
        "함께 씁니다. 동시 처리 한도의 적정값을 처리량과 지연의 곱으로 가늠하고, 지연 측정으로 큐가 생기는 시점을 찾습니다.",
    },
  ],
};
