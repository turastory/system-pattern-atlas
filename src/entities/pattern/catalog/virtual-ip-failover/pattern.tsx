import type { Pattern } from "@/entities/pattern/model/pattern";

export const virtualIpFailoverPattern: Pattern = {
  slug: "virtual-ip-failover",
  name: "Virtual IP Failover",
  nameKo: "가상 IP 장애 조치",
  aliases: [
    "VRRP",
    "floating IP",
    "keepalived",
    "VIP",
    "advert_int",
    "track_script",
    "gratuitous ARP",
    "Elastic IP",
    "가상 IP",
    "플로팅 IP",
  ],
  kind: "pattern",
  category: "failover",
  summary: "여러 장비가 가상 IP 하나를 공유하다가 마스터가 죽으면 백업이 그 IP를 넘겨받습니다",
  description:
    "마스터가 정해진 간격으로 VRRP 광고를 보내고, 백업은 광고 간격의 3배에 Skew_Time을 더한 시간 동안 광고가 없으면 가상 IP를 넘겨받아 gratuitous ARP를 보냅니다. 클라이언트는 같은 주소로 계속 보내므로 DNS 캐시를 기다리지 않습니다. 광고는 keepalived가 살아 있다는 뜻일 뿐이라 서비스 검사를 묶어야 하고, 장비 사이의 광고만 끊기면 두 장비가 모두 마스터가 됩니다. 장면은 keepalived 2.3.3을 한 Docker 브리지 네트워크에서 돌린 로컬 실행 기록입니다.",
  tags: ["VRRP", "keepalived", "RFC 9568", "Pacemaker", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/virtual-ip-failover/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/virtual-ip-failover/VirtualIpFailoverStory").then(
      (m) => m.VirtualIpFailoverStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/virtual-ip-failover/VirtualIpFailoverThumbnail").then(
      (m) => m.VirtualIpFailoverThumbnail,
    ),
  sources: [
    {
      fileName: "vrrp.ts",
      role: "TypeScript (RFC 9568 timers, who holds the IP, keepalived track_script)",
      language: "typescript",
      load: () => import("@/snippets/virtual-ip-failover/vrrp.ts?raw"),
    },
    {
      fileName: "vrrp.go",
      role: "Go (a Backup router's down timer)",
      language: "go",
      load: () => import("@/snippets/virtual-ip-failover/vrrp.go?raw"),
    },
    {
      fileName: "keepalived.conf",
      role: "keepalived 2.3 config with a tracked web server check",
      language: "config",
      load: () => import("@/snippets/virtual-ip-failover/keepalived.conf?raw"),
    },
  ],
};
