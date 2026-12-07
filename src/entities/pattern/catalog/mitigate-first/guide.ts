import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/mitigate-first.tsv
// 수치는 research/verify/mitigate-first에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (nginx 1.30 뒤 Go 1.26 인스턴스, colima VM 4 vCPU). 원인 조사 시간 25초는 정해 둔 가정입니다.
export const guide: PatternGuide = {
  whenToUse: [
    "장애가 최근 배포나 설정 변경과 함께 시작됐을 때. SRE 워크북은 장애가 배포 주기와 맞물리면 최근 릴리스를 롤백할 수 있다고 적습니다. 원인 조사에 25초가 걸린다고 둔 로컬 실행에서 원인부터 찾은 대응은 실패 1,142건, 38.2초였고, 15초에 롤백한 대응은 308건, 10.4초였습니다.",
    "원인의 위치만 알고 세부는 아직 모를 때. SRE 워크북은 완화하려면 원인의 세부가 아니라 위치만 알면 된다고 적습니다. 문제 기능, 문제 인스턴스, 문제 리전처럼 위치를 좁히면 그 단위로 끄거나 뺄 수 있습니다.",
    "미리 준비하고 연습해 둔 완화 수단이 있을 때. Jennifer Mace는 서비스마다 범용 완화 수단을 적어도 한두 개 준비해 두라고 권합니다. 평소에 써 봐야 동작을 확인할 수 있고, 쓰지 않는 수단은 장애 때 동작하지 않습니다.",
  ],
  whenNotToUse: [
    "완화 조치가 남은 용량을 넘길 때. 기록한 로컬 실행에서 초당 380건을 받는 인스턴스 셋 중 하나를 드레인하자 실패가 초당 38건(500)에서 72.5건(503)으로 늘었습니다. 인스턴스를 하나 먼저 더한 뒤 드레인하자 드레인 뒤 실패는 3건이었습니다.",
    "직전 버전이 지금의 데이터를 읽지 못할 때. AWS는 롤백하지 못하는 가장 흔한 이유로 새 버전이 쓴 형식을 옛 버전이 읽지 못하는 프로토콜 변경을 꼽습니다. 이때는 롤백 대신 플래그 끄기나 고친 버전을 내보내는 롤포워드를 고릅니다.",
    "완화로 원인 분석을 대신할 때. SRE 워크북의 Google Home 사례에서 완화는 영향을 세 번 멈췄지만 재발을 막은 것은 원인을 찾은 뒤였습니다. 완화 중에도 로그 같은 증거를 남겨 두고, 피해가 멈추면 원인을 분석합니다.",
  ],
  cases: [
    {
      title: "SRE 워크북: GKE 클러스터 생성 장애",
      scenario:
        "유럽의 클러스터 생성(CreateCluster)이 모두 실패했고, 대응자는 오전 9시 56분에 손상된 이미지를 찾았습니다. 손상된 이미지를 지운 뒤 12시 11분에 오류율이 0%가 됐습니다. 워크북은 원인의 위치를 찾은 시점에 이미지를 모두 알려진 정상 상태로 롤백했다면 오전 10시에 완화됐을 것이라고 평가합니다.",
      sourceLabel: "Google SRE Workbook: Incident Response",
      sourceUrl: "https://sre.google/workbook/incident-response/",
    },
    {
      title: "Cloudflare 2019년 7월 2일 장애",
      scenario:
        "WAF 규칙 하나가 전 세계 서버의 CPU를 100% 가까이 쓰게 했습니다. 14시 2분에 WAF를 전 세계에서 끄는 global terminate가 제안됐고 14시 7분에 실행됐으며, 14시 9분에 트래픽과 CPU가 돌아왔습니다. 원인을 이해하고 고친 뒤 WAF를 다시 켠 것은 14시 52분이었습니다.",
      sourceLabel: "Cloudflare Blog: Details of the Cloudflare outage on July 2, 2019",
      sourceUrl: "https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/",
    },
    {
      title: "Google Cloud 2025년 6월 12일 장애",
      scenario:
        "SRE는 2분 안에 대응을 시작했고 10분 안에 원인을 찾았지만, 새 코드 경로를 끄는 red-button의 배포는 약 40분 뒤에 끝났습니다. us-central1 같은 큰 리전에서는 그 뒤 Service Control 태스크가 다시 시작되면서 의존하던 Spanner 테이블에 몰림 현상이 생겼고, 완전히 복구되기까지 최대 약 2시간 40분이 걸렸습니다.",
      sourceLabel: "Google Cloud Service Health: Incident ow5i3PPK96RduMcb1SsW",
      sourceUrl: "https://status.cloud.google.com/incidents/ow5i3PPK96RduMcb1SsW",
    },
    {
      title: "Jennifer Mace, Generic mitigations (2020)",
      scenario:
        "Mace는 범용 완화 수단을 장애를 다 이해하지 못해도 쓸 수 있는 조치로 정의하고 롤백, 데이터 롤백, 기능 줄이기, 인스턴스 늘리기, 차단 목록, 드레인, 격리를 예로 듭니다. 그리고 고치는 데 걸린 시간보다 완화까지 걸린 시간을 성공의 척도로 삼자고 제안합니다.",
      sourceLabel: "O'Reilly: Generic mitigations",
      sourceUrl: "https://www.oreilly.com/content/generic-mitigations/",
    },
  ],
  alternatives: [
    {
      name: "롤백",
      slug: "rollback",
      reason:
        "Mace는 바이너리 롤백을 아마 가장 흔한 범용 완화 수단으로 꼽습니다. 직전 버전을 다시 배포하는지, 떠 있는 옛 버전으로 트래픽을 옮기는지에 따라 멈추는 시간이 크게 다릅니다.",
    },
    {
      name: "피처 플래그",
      slug: "feature-flag",
      reason:
        "문제 기능만 배포 없이 끕니다. 기록한 로컬 실행에서 플래그를 끈 뒤 실패한 요청은 0건이었습니다.",
    },
    {
      name: "단계적 기능 축소",
      slug: "graceful-degradation",
      reason:
        "Mace가 꼽은 degrade에 해당합니다. 일을 덜 하더라도 살아 있게 해서 전체가 멈추는 것을 막습니다.",
    },
    {
      name: "인시던트 지휘관",
      slug: "incident-commander",
      reason:
        "대응 전체를 한 사람이 조율하면, 완화를 먼저 할지 원인을 더 볼지를 누가 정하는지가 분명해집니다.",
    },
  ],
};
