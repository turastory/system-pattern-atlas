import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/cascading-failure.tsv
export const guide: PatternGuide = {
  whenToUse: [
    "서버 하나가 빠지자 이웃 서버가 차례로 쓰러집니다. 빠진 서버의 부하가 남은 서버로 옮겨 가 그 서버들도 과부하에 빠집니다. Google SRE 책은 연쇄 장애를 양의 되먹임으로 시간이 갈수록 커지는 장애로 정의하고, 가장 흔한 원인으로 과부하를 꼽습니다.",
    "느린 의존성이 호출하는 쪽의 스레드를 붙잡습니다. 응답을 기다리는 요청이 스레드와 커넥션을 차지해, 그 의존성과 무관한 요청까지 실패합니다. Google SRE 책의 예에서는 요청 5%가 끝나지 않고 데드라인이 100초면 프런트엔드 스레드가 모자라 요청 80.4%가 실패합니다.",
    "헬스 체크가 아직 일할 수 있는 서버를 빼냅니다. 과부하로 느려진 서버가 헬스 체크에 실패해 빠지면 남은 서버의 부하가 더 커집니다. Google SRE 책은 헬스 체크 실패가 서버 크래시와 비슷한 효과를 내고, 비정상 작업을 재시작하는 스케줄러가 서비스를 더 나쁘게 만들 수 있다고 설명합니다.",
    "되살아난 서버가 받자마자 다시 쓰러집니다. 다른 서버가 아직 쓰러져 있으면 몇 대 안 되는 서버가 전체 부하를 받습니다. Google SRE 책은 서버가 온라인이 되는 즉시 매우 많은 요청이 몰려 거의 바로 실패하므로 이 상태를 벗어나기 어렵다고 설명합니다.",
  ],
  whenNotToUse: [
    "실패가 한 구성 요소 안에 머뭅니다. 이웃 서버나 호출하는 쪽이 멀쩡하면 격리가 작동한 경우입니다. 그 구성 요소의 원인만 고칩니다.",
    "계기를 없앴는데도 과부하가 이어집니다. 장애가 번지는 과정보다 스스로 유지되는 상태가 문제이므로 준안정 장애에 가깝습니다. Huang 등(OSDI 2022)은 실무에서 연쇄 장애나 재시도 폭주라고 불러 온 장애 가운데 준안정 장애가 있다고 설명합니다.",
    "재시도로 부하가 몇 배로 불어나는 것이 핵심입니다. 이때는 재시도 폭주 항목이 더 구체적입니다. 재시도는 연쇄 장애를 키우는 여러 경로 중 하나입니다.",
  ],
  tradeoffs: [
    "헬스 체크는 무엇을 확인하는지 구분해 둡니다. Google SRE 책은 프로세스 헬스 체크(바이너리가 응답하는가)와 서비스 헬스 체크(지금 이 요청을 처리할 수 있는가)를 나누라고 권합니다. Envoy는 건강한 호스트 비율이 healthy_panic_threshold(기본 50%) 아래로 떨어지면 건강 상태를 무시하고 모든 호스트에 분산합니다. 이 시뮬레이션에서 패닉 모드만 켜면 크래시는 멈추지만, 재시도와 시간 초과된 요청이 큐를 채워 /search 요청이 40% 넘게 계속 실패합니다.",
    "시뮬레이션은 단순화한 모델입니다. 서버 네 대가 각각 초당 40건을 도착 순서대로 처리하고, 큐가 120건을 넘으면 메모리 부족으로 죽어 8초 뒤 빈 상태로 돌아옵니다. 프런트엔드 스레드 130개를 두 엔드포인트가 함께 쓰고, 헬스 체크는 큐 대기가 0.5초를 넘으면 실패합니다.",
  ],
  cases: [
    {
      title: "Amazon EBS, 2011년 4월 us-east-1",
      scenario:
        "한 가용 영역의 장애가 리전 전체의 API로 번졌습니다. 네트워크 변경 뒤 많은 EBS 노드가 새 복제본 자리를 찾느라 클러스터 용량을 다 써서 볼륨 생성 요청을 처리하지 못했습니다. 타임아웃이 긴 이 호출이 쌓여 리전 단위 컨트롤 플레인의 스레드를 모두 차지했고, 다른 가용 영역의 API 요청까지 실패했습니다. AWS는 스레드 고갈을 막도록 타임아웃 로직을 고치겠다고 했습니다.",
      sourceLabel:
        "AWS: Summary of the Amazon EC2 and Amazon RDS Service Disruption in the US East Region",
      sourceUrl: "https://aws.amazon.com/message/65648/",
    },
    {
      title: "Amazon Kinesis, 2020년 11월 us-east-1",
      scenario:
        "Kinesis 장애가 이를 쓰는 서비스의 자원 고갈로 번졌습니다. 프런트엔드 서버를 늘리자 모든 서버의 스레드 수가 운영체제 한도를 넘어 요청을 라우팅하지 못했습니다. Cognito 웹 서버는 밀린 Kinesis 버퍼에서 막혔고, Lambda는 CloudWatch로 못 보낸 지표를 로컬에 쌓다가 호스트에 메모리 경합이 생겨 오류가 늘었습니다.",
      sourceLabel:
        "AWS: Summary of the Amazon Kinesis Event in the Northern Virginia (US-EAST-1) Region",
      sourceUrl: "https://aws.amazon.com/message/11201/",
    },
    {
      title: "Slack, 2021년 1월 4일",
      scenario:
        "헬스 체크와 오토스케일링이 장애 중 용량을 빼냈습니다. AWS Transit Gateway의 패킷 손실로 웹 계층이 포화되자, 자동화가 백엔드에 닿지 못하는 인스턴스를 비정상으로 표시해 교체했고 오토스케일링은 웹 계층을 줄였습니다. 한꺼번에 몰린 프로비저닝이 provision-service의 열린 파일 한도를 넘겨 증설도 막혔습니다. provision-service를 고친 뒤에도 헬스 체크 실패는 많았지만, 로드 밸런서의 패닉 모드가 모든 인스턴스로 요청을 나누고 재시도와 서킷 브레이킹이 더해져 서비스가 돌아왔습니다.",
      sourceLabel: "Slack Engineering: Slack's Outage on January 4th 2021",
      sourceUrl: "https://slack.engineering/slacks-outage-on-january-4th-2021/",
    },
  ],
  alternatives: [
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "과부하 서버가 넘치는 요청을 일찍 거절합니다. 서버가 쓰러지지 않으니 그 부하가 이웃으로 넘어가지 않습니다.",
    },
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason:
        "의존성마다 스레드와 커넥션을 나눕니다. 한 의존성이 느려져도 다른 요청이 쓸 자원이 남습니다.",
    },
    {
      name: "타임아웃",
      slug: "timeout",
      reason:
        "느린 호출을 기다리는 시간에 상한을 둡니다. 데드라인 전파와 함께 쓰면 이미 포기한 요청을 아래 서비스가 처리하지 않습니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "실패가 이어지는 의존성 호출을 보내지 않고 바로 실패시킵니다. 호출하는 쪽 자원이 함께 묶이지 않습니다.",
    },
    {
      name: "준안정 장애",
      slug: "metastable-failure",
      reason:
        "번진 뒤 스스로 유지되는 상태를 다룹니다. 연쇄 장애는 번지는 과정이고, 준안정 장애는 계기가 사라져도 과부하가 남는 상태입니다.",
    },
  ],
};
