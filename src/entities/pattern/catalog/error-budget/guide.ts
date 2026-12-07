import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/error-budget.tsv
// 수치는 research/verify/error-budget에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (colima VM 4 vCPU, Prometheus 3.8.0, client_golang v1.25.0, 다른 컨테이너와 VM을 함께 씀).
export const guide: PatternGuide = {
  origin:
    "Google SRE 책(2016)의 3장 Embracing Risk가 SLO에서 나온 오류 예산으로 릴리스 속도를 정하는 방법을 설명했고, SRE Workbook(2018)이 예시 오류 예산 정책을 부록으로 실었습니다.",
  whenToUse: [
    "기능 배포와 신뢰성 작업이 우선순위를 다툴 때. Google SRE 책은 오류 예산이 제품 개발 팀과 SRE에게 혁신과 신뢰성 사이의 균형을 잡을 공통 인센티브를 준다고 적습니다. 예산이 거의 남지 않으면 제품 개발자가 스스로 테스트를 늘리거나 배포 속도를 늦추자고 합니다.",
    "SLO를 놓쳤을 때 할 일을 미리 정해 두고 싶을 때. SRE Workbook은 오류 예산을 집행하려면 문서로 된 정책부터 있어야 한다고 적습니다. 예시 정책은 예산을 넘기면 P0 문제와 보안 수정 말고는 변경을 멈춥니다.",
    "장애마다 후속 조치의 크기를 정할 때. 예시 정책은 한 장애가 4주 예산의 20%를 넘게 쓰면 포스트모템을 쓰게 합니다. 기록한 로컬 실행에서 붐빌 때의 1초 장애는 예산의 72%, 한산할 때의 같은 1초 장애는 14%를 썼습니다.",
  ],
  whenNotToUse: [
    "SLO에 이해관계자가 동의하지 않았을 때. SRE Workbook은 SLO가 쓸모 있으려면 이해관계자 모두가 동의해야 한다고 적습니다. 예산을 근거로 배포를 멈추려면 그 SLO가 합의돼 있어야 합니다.",
    "요청이 고르지 않은데 시간 창으로만 셀 때. Google Cloud Monitoring 문서는 창 기반 SLO에서 요청이 적은 구간도 많은 구간만큼 SLO에 영향을 준다고 적습니다. 기록한 로컬 실행에서 1초 창으로 세자 한산할 때와 붐빌 때의 1초 장애가 둘 다 예산의 33%로 같았고, 요청으로 세면 14%와 72%였습니다.",
    "예산을 처벌 수단으로 쓸 때. SRE Workbook의 예시 정책은 SLO를 놓친 데 대한 처벌이 목적이 아니라고 적습니다. 계산에 이견이 있으면 CTO에게 올려 결정합니다.",
  ],
  cases: [
    {
      title: "Google: 오류 예산으로 릴리스 속도 정하기",
      scenario:
        "제품 관리 쪽이 분기에 기대하는 가동률로 SLO를 정하고, 중립적인 제3자인 모니터링 시스템이 실제 가동률을 잽니다. 두 값의 차이가 그 분기에 남은 예산이고, 예산이 남은 동안 새 릴리스를 내보냅니다. SLO 위반으로 예산을 다 쓰면 릴리스를 잠시 멈추고 시스템 테스트와 개발에 자원을 더 들입니다.",
      sourceLabel: "Google SRE Book: Embracing Risk",
      sourceUrl: "https://sre.google/sre-book/embracing-risk/",
    },
    {
      title: "SRE Workbook: 예시 오류 예산 정책",
      scenario:
        "직전 4주 창에서 예산을 넘기면 P0 문제와 보안 수정 말고는 모든 변경과 릴리스를 SLO 안으로 돌아올 때까지 멈춥니다. 한 장애가 4주 예산의 20%를 넘게 쓰면 포스트모템을 쓰고 P0 action item을 하나 이상 넣습니다. 계산에 이견이 있으면 CTO가 정합니다.",
      sourceLabel: "SRE Workbook: Example Error Budget Policy",
      sourceUrl: "https://sre.google/workbook/error-budget-policy/",
    },
    {
      title: "Google Cloud Monitoring: 요청 기반과 창 기반 예산",
      scenario:
        "오류 예산을 (1 - SLO 목표) × 준수 기간의 대상 이벤트 수로 계산합니다. 7일 롤링 기간에 85% SLO를 두고 요청 60,480건을 받았다면 9,072건이 예산입니다. 창 기반 SLO는 30일 동안 1분 구간으로 99%를 두면 43,200분 가운데 42,768분이 좋아야 합니다.",
      sourceLabel: "Google Cloud: Concepts in service monitoring",
      sourceUrl: "https://docs.cloud.google.com/stackdriver/docs/solutions/slo-monitoring",
    },
  ],
  alternatives: [
    {
      name: "SLI와 SLO",
      slug: "sli-slo",
      reason: "오류 예산은 SLO에서 나옵니다. SLO가 허용하는 실패량이 곧 오류 예산입니다.",
    },
    {
      name: "지속적 전달",
      slug: "continuous-delivery",
      reason: "예산이 남으면 배포를 계속하고, 소진되면 배포를 멈춰 안정화에 집중합니다.",
    },
    {
      name: "카나리 배포",
      slug: "canary-release",
      reason:
        "변경을 일부 트래픽에 먼저 내보냅니다. SRE Workbook은 카나리가 예산에 주는 영향이 결함에 노출된 트래픽 양에 비례한다고 적습니다.",
    },
    {
      name: "소진율 알림",
      slug: "burn-rate-alert",
      reason: "오류 예산이 소진되는 속도를 기준으로 알림 여부를 정합니다.",
    },
  ],
};
