import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/horizontal-scaling.tsv
// 수치는 research/verify/horizontal-scaling에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, 인스턴스마다 vCPU 하나, nginx와 PostgreSQL 17.12는 vCPU 0).
export const guide: PatternGuide = {
  whenToUse: [
    "요청끼리 독립이고 인스턴스가 상태를 갖지 않을 때. Azure는 특정 인스턴스에 기대지 말고 가능한 한 무상태로 설계하라고 권합니다. 기록한 로컬 실행에서 CPU만 쓰는 서비스는 인스턴스 1개에서 3개로 늘리자 초당 190.1건에서 565.1건이 됐습니다.",
    "부하가 시간에 따라 오르내릴 때. Azure는 수직 확장은 재배포 동안 멈추는 경우가 많아 자동화가 드물고, 수평 확장은 기존 인스턴스가 요청을 받는 동안 인스턴스를 더하고 뺄 수 있다고 설명합니다. Kubernetes의 Horizontal Pod Autoscaler는 지표에 맞춰 파드 수를 기본 15초마다 다시 계산합니다.",
    "인스턴스 하나가 죽어도 서비스가 이어져야 할 때. Azure는 여러 가용 영역에 걸쳐 수평 확장하면 처리량과 함께 영역 장애에 대한 회복력도 얻는다고 설명합니다.",
  ],
  whenNotToUse: [
    "모든 인스턴스가 함께 쓰는 DB가 병목일 때. Azure는 백엔드 DB가 병목이면 웹 서버를 더해도 소용없다고 설명합니다. 기록한 로컬 실행에서 요청마다 PostgreSQL 쿼리를 하나 더하자 인스턴스 1개, 2개, 3개가 초당 175.3건, 236.5건, 239.5건이었습니다.",
    "세션 같은 상태가 인스턴스 메모리에 있을 때. 라운드 로빈 로드 밸런서는 다음 요청을 상태가 없는 인스턴스로 보낼 수 있습니다. 기록한 로컬 실행에서 세션을 메모리에 둔 인스턴스 3개는 /me 2,000건 중 1,327건을 401로 답했습니다. 상태를 밖으로 옮기기 전까지는 수직 확장이 안전합니다.",
    "한 대로 충분하고 더 큰 머신이 남아 있을 때. 수직 확장은 코드를 바꾸지 않습니다. Stack Overflow는 2016년에 웹 서버 9대를 주로 쓰면서도 웹 서버 1대로 Q&A 네트워크를 돌릴 수 있다고 적었습니다. 기록한 로컬 실행에서 vCPU 3개짜리 인스턴스 하나는 vCPU 1개짜리 3개와 거의 같은 초당 564.9건을 처리했습니다.",
  ],
  cases: [
    {
      title: "Figma: 가장 큰 인스턴스에서 수평 샤딩까지",
      scenario:
        "2020년에는 AWS에서 가장 큰 물리 인스턴스 하나로 Postgres를 돌렸습니다. 2022년까지 캐시, 읽기 복제본, 수직 분할한 DB 십여 대로 늘렸고, 일부 테이블이 DB 한 대에 너무 커지자 수평 샤딩으로 갔습니다. DB 스택은 2020년 이후 100배 가까이 커졌습니다.",
      sourceLabel: "Figma: How Figma's databases team lived to tell the scale (2024)",
      sourceUrl: "https://www.figma.com/blog/how-figmas-databases-team-lived-to-tell-the-scale/",
    },
    {
      title: "Stack Overflow: 적은 수의 큰 서버",
      scenario:
        "2016년 기준 IIS 웹 서버 11대(주 서버 9대)와 SQL Server 4대를 썼고, 2016년 2월 9일 하루 로드 밸런서가 받은 HTTP 요청은 209,420,973회였습니다. SQL Server는 RAM 384GB와 768GB 서버입니다. 웹 서버 1대만으로도 Q&A 네트워크 전체를 돌릴 수 있다고 적었습니다.",
      sourceLabel: "Nick Craver: Stack Overflow: The Architecture - 2016 Edition",
      sourceUrl:
        "https://nickcraver.com/blog/2016/02/17/stack-overflow-the-architecture-2016-edition/",
    },
    {
      title: "Kubernetes: Horizontal Pod Autoscaler",
      scenario:
        "부하가 늘면 파드를 더 띄우는 것을 수평 확장, 이미 도는 파드에 CPU와 메모리를 더 주는 것을 수직 확장으로 구분합니다. HPA는 desiredReplicas = ceil(currentReplicas × currentMetricValue / desiredMetricValue)로 파드 수를 정합니다.",
      sourceLabel: "Kubernetes Docs: Horizontal Pod Autoscaling",
      sourceUrl:
        "https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/",
    },
    {
      title: "The Twelve-Factor App: 무상태 프로세스",
      scenario:
        "프로세스는 무상태이고 아무것도 공유하지 않으며, 메모리와 파일 시스템은 한 트랜잭션 동안의 캐시로만 씁니다. 세션 상태는 만료 시간을 지원하는 Memcached나 Redis 같은 저장소에 두고, 스티키 세션에는 기대지 않습니다.",
      sourceLabel: "The Twelve-Factor App: VI. Processes",
      sourceUrl: "https://12factor.net/processes",
    },
  ],
  alternatives: [
    {
      name: "샤딩",
      slug: "sharding",
      reason:
        "상태를 가진 DB를 수평 확장하려면 데이터를 샤드로 나눠야 합니다. 앱 인스턴스만 늘리면 DB 한 대가 공유 병목으로 남습니다.",
    },
    {
      name: "읽기 복제본",
      slug: "read-replica",
      reason: "DB의 읽기만 여러 대로 나눕니다. 병목이 DB 읽기라면 샤딩보다 먼저 검토합니다.",
    },
    {
      name: "헬스 체크",
      slug: "health-check",
      reason:
        "인스턴스가 늘고 줄면 로드 밸런서가 준비된 인스턴스에만 보내야 합니다. Azure는 새 인스턴스를 초기화한 뒤에 트래픽을 보내라고 권하고, nginx는 실패한 서버를 잠시 빼는 수동 헬스 체크를 기본으로 합니다.",
    },
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "새 인스턴스가 뜨기 전에 급증이 지나갈 수 있습니다. Azure는 용량이 모자라는 동안 들어오는 일을 조절하라고 권합니다.",
    },
    {
      name: "범용 확장성 법칙",
      slug: "universal-scalability-law",
      reason:
        "인스턴스를 늘릴 때 경합과 일관성 비용으로 처리량이 꺾이는 지점을 어림합니다. 기록한 로컬 실행에서 DB를 함께 쓰는 쪽의 정점은 인스턴스 2.5개로 어림됐습니다. 측정점 세 개에 맞춘 값이라 측정이 아니라 대략의 어림입니다.",
    },
  ],
};
