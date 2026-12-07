import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/sli-slo.tsv
// 수치는 research/verify/sli-slo에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (colima VM 4 vCPU, Prometheus 3.8.0, client_golang v1.25.0, nginx 1.30.8, 다른 컨테이너와 VM을 함께 씀).
export const guide: PatternGuide = {
  origin:
    "Google SRE 책(2016)의 4장 Service Level Objectives가 SLI, SLO, SLA를 정의했고, SRE Workbook(2018)의 2장 Implementing SLOs가 SLI를 좋은 이벤트 수를 전체 이벤트 수로 나눈 비율로 두는 방법을 정리했습니다.",
  whenToUse: [
    "서비스가 충분히 믿을 만한지 숫자로 합의할 때. SRE Workbook은 SLO가 쓸모 있으려면 이해관계자 모두가 동의해야 한다고 적습니다. 운영 팀은 과한 노력이나 번아웃 없이 지킬 수 있다는 데 동의해야 합니다.",
    "지연 목표를 정할 때. SRE Workbook은 지연 SLI를 정한 임계값보다 빠른 요청의 비율로 둡니다. 기록한 로컬 실행에서 10초 창 p99의 평균은 75.1ms, 전체 요청의 p99는 58.5ms로 서로 달랐고, 5xx가 아닌 요청 가운데 100ms 이하로 끝난 비율은 99.38%였습니다.",
    "배포와 신뢰성 작업 사이의 우선순위를 정할 때. Google SRE 책은 SLO를 100% 지키라고 요구하는 대신 SLO를 놓쳐도 되는 비율인 오류 예산을 두고, 매일이나 매주 추적하라고 합니다.",
  ],
  whenNotToUse: [
    "100%를 목표로 둘 때. Google SRE 책은 SLO를 늘 지키라고 요구하는 것은 비현실적이고 바람직하지도 않다고 적습니다. 사용자는 약속한 수준보다 실제로 제공된 수준에 기대어 시스템을 만듭니다.",
    "서버 안에서 센 지표만으로 판정할 때. SRE Workbook은 서버 로그가 백엔드에 닿지 못한 요청을 놓친다고 적습니다. 서비스가 5초 내려간 기록한 로컬 실행에서 실행 전체의 가용성은 서비스 카운터로 99.80%, nginx 접근 로그로 98.13%였습니다.",
    "창별 백분위를 평균 내 판정할 때. Prometheus 문서는 미리 계산한 분위수를 평균 내면 통계적으로 의미 없는 값이 된다고 적습니다. 임계값 아래 요청의 비율은 요청 수를 더해 어떤 기간으로도 다시 구할 수 있습니다.",
  ],
  cases: [
    {
      title: "Google: 전역 Chubby의 계획된 장애",
      scenario:
        "전역 Chubby가 SLO를 지키되 크게 넘지 않게 합니다. 실제 장애가 드물자 서비스들이 Chubby가 멈추지 않는다고 가정하고 의존성을 늘렸습니다. 분기 안에 실제 장애로 가용성이 목표 아래로 내려가지 않으면 시스템을 일부러 내려 그런 의존성을 드러냅니다.",
      sourceLabel: "Google SRE Book: Service Level Objectives",
      sourceUrl: "https://sre.google/sre-book/service-level-objectives/",
    },
    {
      title: "SRE Workbook: SLI 측정 위치 비교",
      scenario:
        "홈 페이지 지연 SLI를 서버 로그로 재면 백엔드에 닿지 못한 요청을 놓치고, 브라우저에서 도는 프로버로 재면 네트워크에 닿지 못한 오류도 잡는다고 비교합니다. 예제 게임 서비스는 서버 로그, 로드 밸런서, 블랙박스 모니터링, 클라이언트 계측 가운데 지표가 이미 있고 사용자 경험에 더 가까운 로드 밸런서 지표를 씁니다.",
      sourceLabel: "SRE Workbook: Implementing SLOs",
      sourceUrl: "https://sre.google/workbook/implementing-slos/",
    },
    {
      title: "Google Cloud Monitoring: 롤링 기간과 달력 기간",
      scenario:
        "SLO마다 준수 기간을 롤링 기간이나 달력 기간으로 고릅니다. 롤링 기간은 가장 오래된 데이터가 계산에서 빠지고, 달력 기간은 준수 기간과 오류 예산이 달력 경계에서 초기화됩니다.",
      sourceLabel: "Google Cloud: Concepts in service monitoring",
      sourceUrl: "https://docs.cloud.google.com/stackdriver/docs/solutions/slo-monitoring",
    },
    {
      title: "Prometheus: 히스토그램 버킷으로 SLO 계산",
      scenario:
        "요청의 95%를 300ms 안에 처리한다는 SLO라면 상한이 0.3인 버킷을 두고, 그 버킷의 비율을 _count로 나눠 바로 구합니다. 정확히 그 경계의 버킷이 있어야 하고, 없으면 보간 없이 결과를 돌려주지 않습니다.",
      sourceLabel: "Prometheus Docs: Histograms and summaries",
      sourceUrl: "https://prometheus.io/docs/practices/histograms/",
    },
  ],
  alternatives: [
    {
      name: "오류 예산",
      slug: "error-budget",
      reason:
        "SLO가 허용하는 실패량을 예산으로 두고, 남은 예산으로 배포를 계속할지 멈출지 정합니다.",
    },
    {
      name: "네 가지 황금 신호",
      slug: "golden-signals",
      reason: "지연과 오류 같은 황금 신호가 SLI의 기본 후보가 됩니다.",
    },
    {
      name: "백분위수와 평균",
      slug: "percentiles",
      reason:
        "지연 분포를 읽는 방법입니다. 백분위수는 평균 낼 수 없으므로 SLO는 임계값 아래 요청의 비율로 정하는 편이 합치기 쉽습니다.",
    },
    {
      name: "블랙박스 모니터링",
      slug: "black-box-monitoring",
      reason:
        "서버 밖에서 사용자처럼 요청해 봅니다. 서버 안에서 센 SLI가 놓치는, 서버에 닿지 않은 실패를 잡습니다.",
    },
  ],
};
