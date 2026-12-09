import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/virtual-ip-failover.tsv
// 실행 기록: research/verify/virtual-ip-failover (keepalived 2.3.3, Go 1.26 로컬 실행;
// evidence/verify/virtual-ip-failover)
export const guide: PatternGuide = {
  whenToUse: [
    "같은 LAN 안에서 몇 초 안에 넘겨야 할 때. 백업은 광고 간격 3번과 Skew_Time 동안 광고를 받지 못하면 넘겨받습니다. 이 항목의 로컬 실행에서 lb2는 advert_int 1초일 때 장애 뒤 3.00초, 0.1초일 때 0.30초에 보낸 요청부터 응답했습니다.",
    "클라이언트가 주소를 바꾸거나 DNS 캐시가 만료되기를 기다릴 수 없을 때. 클라이언트는 같은 IP로 계속 보내고, 새 마스터는 gratuitous ARP를 보내 LAN의 장비가 그 IP로 가는 패킷을 자신에게 보내게 합니다.",
    "클라우드에서 공인 IP를 다른 인스턴스에 다시 붙일 수 있을 때. AWS 문서는 Elastic IP 주소를 다른 인스턴스로 빠르게 다시 매핑해 인스턴스나 소프트웨어의 장애를 가릴 수 있다고 설명합니다.",
  ],
  whenNotToUse: [
    "장비들이 서로 다른 네트워크나 리전에 있을 때. VRRP는 한 LAN 안의 라우터 가운데 가상 라우터를 맡을 장비를 고르는 프로토콜입니다. 네트워크가 다르면 이름이 가리키는 주소를 바꾸는 DNS 장애 조치를 씁니다.",
    "광고만으로 서비스 상태를 판단할 수 없을 때. 이 항목의 로컬 실행에서 웹 서버만 죽은 lb1은 VRRP 광고를 계속 보내 가상 IP를 놓지 않았고, 그 뒤 요청 155건이 모두 실패했습니다. keepalived의 track_script로 서비스 검사를 묶어야 IP가 움직입니다.",
    "두 장비 사이의 광고만 끊기고 둘 다 클라이언트에 닿을 수 있을 때. 양쪽이 모두 마스터가 됩니다. RFC 9568은 마스터가 여럿이면 마스터가 없는 것만큼 혼란스러울 수 있다고 말합니다. Pacemaker는 응답이 없는 노드를 펜싱해 자원을 쓰지 못하게 만듭니다.",
  ],
  cases: [
    {
      title: "keepalived: VRRP 인스턴스와 track_script",
      scenario:
        "keepalived는 vrrp_instance로 가상 IP를 나눠 가집니다. priority가 높은 쪽이 마스터가 되고 advert_int마다 광고를 보냅니다. vrrp_script는 interval마다 실행되고, 기본 weight 0이면 fall번 연속 실패한 인스턴스를 FAULT로 만들어 IP를 내려놓게 합니다. nopreempt를 두면 우선순위가 높은 장비가 돌아와도 마스터를 다시 가져가지 않습니다.",
      sourceLabel: "keepalived.conf(5), v2.3.3",
      sourceUrl:
        "https://github.com/acassen/keepalived/blob/v2.3.3/doc/man/man5/keepalived.conf.5.in",
    },
    {
      title: "RFC 9568: VRRP 버전 3",
      scenario:
        "VRRP는 한 LAN의 라우터 가운데 가상 라우터의 주소를 맡을 Active 라우터를 뽑습니다. 광고 간격의 기본값은 1초이고, 백업은 3번의 간격과 우선순위가 높을수록 짧은 Skew_Time을 기다린 뒤 넘겨받습니다. 멈추는 Active 라우터는 우선순위 0인 광고를 보내 백업이 Skew_Time만 기다리게 합니다.",
      sourceLabel: "RFC 9568: Virtual Router Redundancy Protocol (VRRP) Version 3",
      sourceUrl: "https://www.rfc-editor.org/rfc/rfc9568.html",
    },
    {
      title: "Amazon EC2: Elastic IP 다시 매핑",
      scenario:
        "Elastic IP 주소를 다른 인스턴스로 빠르게 다시 매핑해 인스턴스나 소프트웨어의 장애를 가립니다. 연결을 바꾸기 전에 기존 연결을 모두 닫으라고 권합니다. AWS는 Elastic IP를 주로 장애 때 다시 매핑하는 데 쓰고, 노드 사이 통신에는 DNS 호스트 이름을 쓰라고 권합니다.",
      sourceLabel: "Amazon EC2 docs: Elastic IP addresses",
      sourceUrl:
        "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/elastic-ip-addresses-eip.html",
    },
    {
      title: "Pacemaker: 펜싱",
      scenario:
        "Pacemaker는 노드들이 서로 통신하지 못하면서도 자원을 계속 돌리는 스플릿 브레인을 막으려고 펜싱을 씁니다. 응답이 없는 노드도 자원을 돌리고 있을 수 있어서, 다른 곳에서 같은 자원을 시작하기 전에 그 노드가 자원을 못 쓰게 만듭니다. IP 주소가 두 호스트에 올라오면 패킷이 무작위로 한쪽에 가서 그 IP를 쓸 수 없게 된다고 설명합니다.",
      sourceLabel: "Pacemaker Explained: Fencing",
      sourceUrl:
        "https://clusterlabs.org/projects/pacemaker/doc/3.0/Pacemaker_Explained/html/fencing.html",
    },
  ],
  alternatives: [
    {
      name: "DNS 장애 조치",
      slug: "dns-failover",
      reason:
        "장비들이 다른 네트워크나 리전에 있을 때 씁니다. IP를 옮기는 대신 이름이 가리키는 주소를 바꾸고, 리졸버 캐시가 만료되기를 기다립니다.",
    },
    {
      name: "하트비트",
      slug: "heartbeat",
      reason:
        "VRRP 광고가 하트비트입니다. 마스터가 주기적으로 광고를 보내고, 끊기면 백업이 IP를 가져갑니다.",
    },
    {
      name: "스플릿 브레인",
      slug: "split-brain",
      reason:
        "가상 IP 장애 조치가 부를 수 있는 장애입니다. 두 장비 사이의 광고가 끊기면 양쪽이 모두 가상 IP를 가집니다.",
    },
    {
      name: "액티브-패시브",
      slug: "active-passive",
      reason:
        "함께 씁니다. 대기 장비가 가상 IP를 넘겨받아 클라이언트 설정을 바꾸지 않고 전환합니다.",
    },
  ],
};
