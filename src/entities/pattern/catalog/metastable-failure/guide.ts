import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/metastable-failure.tsv
export const guide: PatternGuide = {
  origin:
    "물리학의 준안정성(metastability)에서 온 이름입니다. Facebook이 2014년 엔지니어링 블로그에서 링크 쏠림 장애를 metastable failure state라고 불렀고, Bronson 등이 HotOS 2021 논문에서 여러 사례를 하나의 장애 유형으로 정리했습니다.",
  whenToUse: [
    "계기를 없앴는데도 장애가 이어집니다. Bronson 등은 계기가 사라져도 나쁜 상태가 남고, 쓸모 있는 처리량(goodput)이 쓸 수 없을 만큼 낮은 장애를 준안정 장애로 정의합니다. 상태를 붙잡는 것은 유지 효과(sustaining effect)라는 되먹임입니다.",
    "평소와 같은 부하에서 갑자기 무너졌습니다. 시스템은 부하가 숨은 문턱을 넘은 취약 상태에서 몇 달, 몇 년을 정상으로 돌다가 부하 증가 없이 계기 하나로 무너질 수 있습니다. Bronson 등은 효율이 높아서 많은 시스템이 일부러 취약 상태로 운영한다고 지적합니다.",
    "지목한 원인이 장애마다 다릅니다. 여러 계기가 같은 실패 상태로 이어지므로, 계기를 고쳐도 다음에 다른 계기로 같은 장애가 납니다. Bronson 등은 근본 원인을 계기가 아니라 유지 효과로 봐야 한다고 말합니다.",
    "회복에 재시작이나 큰 폭의 부하 차단이 필요했습니다. Huang 등(OSDI 2022)이 공개 장애 보고서에서 찾은 준안정 장애 사례의 절반이 넘는 곳에서 부하 차단으로 회복했습니다. Bronson 등은 이 상태를 벗어나려면 재부팅이나 부하의 대폭 감소 같은 강한 조치가 필요하다고 씁니다.",
  ],
  whenNotToUse: [
    "계기를 없애면 바로 회복합니다. Bronson 등은 서비스 거부 공격, limplock, livelock처럼 계기가 사라지면 풀리는 장애는 준안정 장애가 아니라고 구분합니다. 단순 과부하라면 계기를 고치거나 용량을 늘립니다.",
    "문제가 장애가 번지는 경로입니다. 한 서버의 장애가 공유 자원과 호출자를 타고 퍼지는 과정은 연쇄 장애 항목이 다룹니다. 번진 뒤에도 계기 없이 과부하가 남는다면 준안정 장애이기도 합니다.",
    "되먹임이 재시도 하나뿐입니다. 재시도 증폭의 계산과 대책은 재시도 폭주 항목이 더 구체적입니다. Huang 등의 조사에서 재시도는 절반이 넘는 사례의 유지 효과였습니다.",
  ],
  tradeoffs: [
    "계기만 고치면 다음 장애를 키울 수 있습니다. Huang 등은 2014년 SimpleDB 장애 뒤 서버가 락 서비스 재시도를 멈추지 말아야 한다고 바꾼 결정이 증폭을 더 키울 수 있었다고 분석합니다. 약 1년 뒤 DynamoDB에서는 스토리지 노드가 멤버십 요청 재시도를 멈추지 않아 같은 유형의 장애가 났습니다.",
    "유지 효과는 부하를 늘리거나 용량을 줄입니다. Huang 등은 되먹임을 작업 증폭(재시도, 요청당 비용 증가)과 용량 저하 증폭(가비지 컬렉션, 비어서 채워지지 않는 캐시)으로 나눕니다. Bronson 등은 재시도, look-aside 캐시, 느린 오류 처리, 링크 쏠림을 예로 듭니다.",
    "숨은 용량 아래에서만 스스로 회복합니다. Bronson 등의 예에서 초당 300건을 처리하는 DB에 1초 타임아웃과 재시도 한 번을 두면, 부하가 150 미만일 때만 계기 뒤에 회복합니다. 90% 적중률 캐시로 3,000건을 받는 시스템도 캐시를 잃으면 300건이 한계입니다. 이 시뮬레이션에서 같은 2초 중단 뒤 100/s는 2초, 140/s는 7초 만에 회복하고 280/s는 회복하지 못합니다.",
    "과부하 때는 정책을 바꿔 goodput을 지킵니다. Bronson 등은 재시도 끄기, 재시도 예산, LIFO, 짧은 내부 큐, 우선순위, 부하 차단을 들고, 지속 과부하는 일정 구간의 최소 큐 대기 시간으로 알아보라고 합니다. folly의 Codel은 기본값에서 지난 100ms 동안 최소 큐 대기가 5ms를 넘으면 과부하로 보고, 그동안 10ms 넘게 기다린 요청을 버립니다. 이 시뮬레이션에서는 Codel을 켜면 계기가 끝난 뒤 2초 안에 빠져나옵니다. 같은 시뮬레이션에서 Envoy 기본 재시도 예산(20%, 최소 3)으로는 300 중 280의 부하에서 빠져나오지 못합니다.",
    "캐시는 누가 채우는지가 회복을 가릅니다. look-aside 캐시는 애플리케이션이 받은 답으로만 채워져, DB 응답이 늦으면 비어 있는 채로 남습니다. Bronson 등은 너그러운 타임아웃을 둔 read-through 캐시라면 애플리케이션이 포기한 답으로도 캐시가 차 회복한다고 설명합니다. 이 시뮬레이션에서 look-aside 캐시는 26%에서 멈추고 DB 재시작도 소용없지만, read-through 캐시는 12초 만에 회복합니다.",
    "시뮬레이션은 단순화한 모델입니다. DB는 초당 300건을 도착 순서대로 처리하고, 대기열이 600건이면 새 요청을 바로 거절합니다. 클라이언트가 포기한 요청도 DB는 끝까지 처리합니다. 시뮬레이션의 Codel은 100ms 틱에 맞춰 target 100ms, interval 500ms를 쓰며, folly 기본값(target 5ms, interval 100ms)과 다릅니다.",
  ],
  cases: [
    {
      title: "Facebook TAO와 MySQL, 2014년 공개",
      scenario:
        "커넥션 풀 정책이 링크 하나의 혼잡을 붙잡아 뒀습니다. 혼잡한 링크를 지나는 커넥션의 쿼리가 늦게 끝나고, MRU 커넥션 풀은 그 커넥션을 계속 재사용해 트래픽이 그 링크에 몰렸습니다. 계기는 대량 전송, 하드웨어 고장, 쿼리 급증으로 매번 달랐고 2년 넘게 원인을 찾지 못했습니다. 풀을 최대 수명이 있는 LRU로 바꾸자 쏠림이 몇 초 안에 사라졌습니다.",
      sourceLabel:
        "Engineering at Meta: Solving the Mystery of Link Imbalance: A Metastable Failure State at Scale",
      sourceUrl:
        "https://engineering.fb.com/2014/11/14/production-engineering/solving-the-mystery-of-link-imbalance-a-metastable-failure-state-at-scale/",
    },
    {
      title: "Twitter 핵심 서비스의 피크 부하 테스트",
      scenario:
        "부하를 되돌려도 성공률이 회복하지 않았습니다. 피크 부하 테스트로 큐가 길어지자 가비지 컬렉션이 늘어 처리가 느려졌고, 그만큼 큐가 더 길어졌습니다. 운영자가 두 차례 부하를 줄여 테스트 전 수준으로 되돌렸지만 성공률은 계속 떨어졌고, 서비스를 재시작할 때까지 SLO 아래에 머물렀습니다.",
      sourceLabel: "Huang et al., OSDI 2022: Metastable Failures in the Wild (section 4)",
      sourceUrl: "https://www.usenix.org/conference/osdi22/presentation/huang-lexiang",
    },
    {
      title: "Amazon SimpleDB, 2014년 6월 us-east-1",
      scenario:
        "짧은 타임아웃과 재시도가 락 서비스 과부하를 이어 갔습니다. 한 데이터 센터에서 일부 서버의 전원이 끊겨 스토리지 노드 여러 대가 한꺼번에 빠지자 락 서비스 부하가 급증했습니다. 정상 노드도 핸드셰이크 타임아웃을 넘겨 몇 번 재시도한 뒤 스스로 클러스터에서 빠졌습니다. 타임아웃을 수동으로 늘리고 메타데이터 노드 일부를 재시작해 복구했습니다.",
      sourceLabel: "AWS: Summary of the Amazon SimpleDB Service Disruption",
      sourceUrl: "https://aws.amazon.com/message/65649/",
    },
  ],
  alternatives: [
    {
      name: "재시도 예산",
      slug: "retry-budget",
      reason:
        "재시도로 늘어나는 부하에 상한을 둡니다. 상한이 여유 용량보다 작아야 되먹임이 끊깁니다.",
    },
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "처리 한도를 넘는 요청을 버립니다. 부하를 숨은 용량 아래로 내려 되먹임 고리를 끊습니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "과부하 대상으로 가는 호출과 재시도를 끊습니다. Bronson 등은 모든 요청을 막는 방법으로 이 패턴을 듭니다.",
    },
    {
      name: "재시도 폭주",
      slug: "retry-storm",
      reason:
        "가장 흔한 유지 효과 하나를 자세히 다룹니다. 층마다 곱해지는 재시도 증폭과 그 대책입니다.",
    },
    {
      name: "연쇄 장애",
      slug: "cascading-failure",
      reason:
        "장애가 공유 자원과 호출자를 타고 번지는 과정입니다. 준안정 장애는 번진 뒤에도 계기 없이 남는 상태입니다.",
    },
  ],
};
