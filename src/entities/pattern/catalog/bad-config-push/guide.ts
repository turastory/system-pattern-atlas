import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/bad-config-push.tsv
// 기록한 실행: research/verify/bad-config-push/run.sh (python:3.13 컨테이너 6개와 호스트의 push.py)
export const guide: PatternGuide = {
  whenToUse: [
    "설정 변경 직후 여러 서버나 리전이 한꺼번에 실패할 때. 코드 배포 없이 장애가 시작됐다면 설정, 정책, 규칙, 기능 파일 같은 데이터 변경을 먼저 봅니다. Google Cloud의 2025년 6월 장애는 정책 데이터 변경이 계기였고, 실패한 코드 경로는 그 전에 리전별로 나간 바이너리 배포 중에 한 번도 실행되지 않았습니다.",
    "설정이 코드보다 빠르고 검사가 적은 경로로 나갈 때. Cloudflare의 WAF 규칙은 Quicksilver로 몇 초 안에 전 세계에 퍼졌고, 위협에 빨리 대응하려고 소프트웨어의 단계적 배포 절차를 거치지 않았습니다.",
    "자동으로 만든 설정 파일이 주기적으로 전체에 배포될 때. Cloudflare의 Bot Management 기능 파일은 몇 분마다 새로 만들어져 네트워크 전체에 배포됩니다. 2025년 11월 18일에는 좋은 파일과 나쁜 파일이 5분마다 번갈아 나가 시스템이 회복했다 다시 실패하기를 되풀이했습니다.",
    "카나리나 단계적 배포가 있는데도 전체로 퍼졌을 때. Google Compute Engine의 2016년 4월 장애에서 카나리 단계는 새 설정이 안전하지 않다고 판단했지만, 그 결론이 배포 과정에 전달되지 않았습니다.",
  ],
  whenNotToUse: [
    "새 코드 바이너리를 배포한 직후일 때. 코드의 단계적 배포와 되돌리기는 카나리 배포와 롤백 항목이 다룹니다. 다만 Google Cloud 2025년 6월 장애처럼 새 코드가 나중의 설정 변경으로 처음 실행되는 경우도 있습니다.",
    "설정은 그대로인데 부하가 늘어 무너질 때. 과부하와 그 되먹임은 재시도 폭주나 준안정 장애 항목이 다룹니다.",
    "같은 설정을 받은 다른 서버는 멀쩡할 때. 잘못된 설정 배포는 같은 값을 받은 서버가 함께 실패하는 것이 특징입니다. 한 서버만 이상하면 그 서버의 하드웨어나 상태를 먼저 봅니다.",
  ],
  cases: [
    {
      title: "Cloudflare WAF, 2019년 7월 2일",
      scenario:
        "역추적이 심한 정규식이 든 WAF 규칙이 몇 초 만에 전역에 퍼졌습니다. 시뮬레이트 모드였는데도 HTTP 처리 CPU가 네트워크 전체에서 100% 가까이 올라 27분 동안 502 오류가 났습니다. WAF를 전역에서 끄는 global kill로 복구했고, 이후 WAF 규칙도 단계적으로 배포하기로 했습니다.",
      sourceLabel: "Cloudflare Blog: Details of the Cloudflare outage on July 2, 2019",
      sourceUrl: "https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/",
    },
    {
      title: "Google Compute Engine, 2016년 4월 11일",
      scenario:
        "카나리가 잡은 잘못된 네트워크 설정이 그대로 점진 배포되었습니다. 쓰지 않는 IP 블록을 지우는 변경에서 설정 관리 소프트웨어의 버그가 드러났고, 카나리의 판단은 두 번째 버그로 배포 과정에 전달되지 않았습니다. 모든 리전의 GCE 인스턴스가 18분 동안 외부 연결을 잃었습니다.",
      sourceLabel: "Google Cloud Status Dashboard: Google Compute Engine Incident #16007",
      sourceUrl: "https://status.cloud.google.com/incident/compute/16007",
    },
    {
      title: "Google Cloud Service Control, 2025년 6월 12일",
      scenario:
        "빈 필드가 든 정책 데이터가 몇 초 만에 전역으로 복제되었습니다. Service Control은 null 포인터로 멈췄고, 해당 코드에는 오류 처리도 기능 플래그도 없었습니다. 서빙 경로를 끄는 red button을 40분 안에 배포했지만 us-central1은 완전히 복구하는 데 최대 약 2시간 40분이 걸렸습니다.",
      sourceLabel: "Google Cloud Service Health: Incident report, 12 June 2025",
      sourceUrl: "https://status.cloud.google.com/incidents/ow5i3PPK96RduMcb1SsW",
    },
    {
      title: "Cloudflare Bot Management, 2025년 11월 18일",
      scenario:
        "크기가 두 배가 된 기능 파일이 전체로 배포되어 프록시가 패닉했습니다. 데이터베이스 권한 변경으로 쿼리가 중복 행을 돌려주었고, 기능 수가 프록시의 런타임 한도 200개를 넘었습니다. 나쁜 파일의 생성과 배포를 멈추고 정상 파일을 배포 큐에 넣어 복구했습니다.",
      sourceLabel: "Cloudflare Blog: Cloudflare outage on November 18, 2025",
      sourceUrl: "https://blog.cloudflare.com/18-november-2025-outage/",
    },
  ],
  alternatives: [
    {
      name: "카나리 배포",
      slug: "canary-release",
      reason:
        "설정 변경도 일부에만 먼저 적용합니다. 잘못된 값이 전체로 퍼지기 전에 멈춥니다. Google SRE 워크북은 카나리 오류율이 대조군과 크게 다르면 배포를 멈추고 되돌리라고 권합니다.",
    },
    {
      name: "셀 기반 아키텍처",
      slug: "cell-based-architecture",
      reason:
        "독립된 셀 단위로 차례로 배포합니다. AWS는 변경을 격리 경계 하나씩 적용하면 실패가 났을 때 영향받는 고객과 자원이 줄어든다고 설명합니다.",
    },
    {
      name: "롤백",
      slug: "rollback",
      reason:
        "원인을 찾기 전에 직전 설정으로 되돌립니다. AWS AppConfig는 배포 중이나 베이크 타임에 CloudWatch 경보가 울리면 배포를 자동으로 되돌립니다.",
    },
  ],
};
