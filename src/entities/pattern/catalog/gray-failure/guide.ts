import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/gray-failure.tsv
// Envoy 동작은 research/verify/gray-failure의 실제 실행 결과입니다 (envoyproxy/envoy:v1.36.4, 2026-12-05).
export const guide: PatternGuide = {
  origin:
    'Huang 등이 HotOS 2017 논문 "Gray Failure: The Achilles\' Heel of Cloud-Scale Systems"에서 Azure 장애 경험을 바탕으로 정의했습니다. 논문은 회색 장애의 핵심 특징을 차등 관찰 가능성으로 꼽습니다. 앱 하나라도 시스템을 비정상으로 보는데 장애 감지기는 정상으로 보는 상태입니다.',
  whenToUse: [
    "헬스 체크는 모두 통과하는데 사용자 요청 일부가 실패할 때. Envoy 1.36.4 실행에서 /healthz만 묻는 헬스 체크는 /checkout을 모두 503으로 돌려주는 호스트를 healthy로 두었습니다.",
    "고객 신고로 장애를 처음 알 때. Huang 등은 감지기가 요청 처리에 중요한 경로를 거치지 않으면, 사용자가 영향을 받은 때와 시스템이 장애를 안 때 사이에 긴 간격이 생긴다고 설명합니다.",
    "한 호스트나 부품만 느리거나 일부만 실패할 때. Gunawi 등은 디스크, SSD, CPU, 메모리, 네트워크 부품 모두가 멈추지 않고 느려지는 장애를 보일 수 있다고 보고합니다.",
    "중복을 늘렸는데 지연이 오히려 늘 때. Huang 등은 요청마다 많은 백엔드로 퍼지는 작업에서는 코어 스위치 하나의 회색 장애가 거의 모든 요청을 늦추고, 코어 스위치가 많을수록 그중 하나가 회색 장애를 겪을 가능성이 커진다고 설명합니다.",
  ],
  whenNotToUse: [
    "프로세스가 죽거나 응답하지 않을 때. 앱과 감지기가 모두 장애로 보는 경우로, 논문은 크래시와 fail-stop 장애를 이쪽에 둡니다. 헬스 체크가 잡아 곧 복구됩니다.",
    "모든 호스트가 똑같이 느리거나 실패할 때. 한 호스트의 문제가 아니라 공유 의존성이나 과부하일 수 있습니다. 이상치 감지는 다른 호스트와 다르게 동작하는 호스트를 빼려는 장치라 원인을 가려내지 못하고, Envoy는 호스트를 max_ejection_percent 비율까지만 뺍니다.",
  ],
  cases: [
    {
      title: "Azure IaaS: 감지기가 못 본 VM 네트워크 장애",
      scenario:
        "장애 감지기와 VM 안의 앱이 다른 경로를 봤습니다. 드라이버 버그로 VM의 네트워크 연결이 끊겼지만, 원격 컴퓨트 매니저는 VM과 로컬 RPC로 통신하는 호스트 에이전트가 전달한 하트비트만 받았습니다. 사용자가 신고할 때까지 복구가 일어나지 않았습니다.",
      sourceLabel:
        "Huang et al., Gray Failure: The Achilles' Heel of Cloud-Scale Systems (HotOS 2017)",
      sourceUrl: "https://www.microsoft.com/en-us/research/wp-content/uploads/2017/06/paper-1.pdf",
    },
    {
      title: "Azure Storage: 고치려다 키운 장애",
      scenario:
        "보고 버그로 용량이 부족한 데이터 서버에 쓰기가 계속 몰렸습니다. 서버가 크래시와 재부팅을 되풀이하자 감지기가 서버를 서비스에서 뺐고, 줄어든 용량이 남은 서버를 압박해 더 많은 서버가 같은 길을 걸었습니다. 결국 대규모 연쇄 장애가 됐습니다.",
      sourceLabel:
        "Huang et al., Gray Failure: The Achilles' Heel of Cloud-Scale Systems (HotOS 2017)",
      sourceUrl: "https://www.microsoft.com/en-us/research/wp-content/uploads/2017/06/paper-1.pdf",
    },
    {
      title: "느려진 하드웨어 101건 (FAST 2018)",
      scenario:
        "죽지 않고 느려진 하드웨어가 클러스터 전체를 늦췄습니다. 12개 기관의 사례에서 1Gbps NIC가 1Kbps로 떨어진 한 대 때문에 작업 슬롯이 오래 묶여 100대 클러스터가 느려졌습니다. 원인을 찾는 데 몇 시간에서 몇 달이 걸린 사례가 많았습니다.",
      sourceLabel:
        "Gunawi et al., Fail-Slow at Scale: Evidence of Hardware Performance Faults in Large Production Systems (FAST 2018)",
      sourceUrl: "https://www.usenix.org/system/files/conference/fast18/fast18-gunawi.pdf",
    },
  ],
  alternatives: [
    {
      name: "이상치 감지",
      slug: "outlier-detection",
      reason:
        "실제 요청의 오류와 지연으로 나쁜 호스트를 골라 뺍니다. Envoy에서는 /healthz 성공이 퇴출을 풀지 않도록 successful_active_health_check_uneject_host를 false로 둡니다.",
    },
    {
      name: "블랙박스 모니터링",
      slug: "black-box-monitoring",
      reason:
        "사용자처럼 밖에서 실제 경로로 요청해 봅니다. 내부 헬스 체크가 놓치는 부분 실패를 사용자 관점에서 잡습니다.",
    },
    {
      name: "헬스 체크",
      slug: "health-check",
      reason:
        "검사 경로를 실제 요청에 가깝게 깊게 만듭니다. 의존성까지 보면 그 의존성이 멈출 때 모든 서버가 함께 빠지므로 fail open과 함께 씁니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "호출하는 쪽에서 실패가 이어지면 호출을 멈춥니다. 대상 전체를 끊으므로 여러 호스트 가운데 하나만 나쁠 때는 호스트 단위로 빼는 이상치 감지가 더 맞습니다.",
    },
  ],
};
