import type { SceneId } from "@/entities/pattern/catalog/virtual-ip-failover/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/virtual-ip-failover.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/virtual-ip-failover에서 keepalived 2.3.3으로 기록한 로컬 실행을
// 다시 그립니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "가상 IP",
        gloss:
          "특정 장비에 묶이지 않고 그때의 마스터가 들고 있는 IP 주소입니다. 클라이언트는 장비가 바뀌어도 이 주소로 보냅니다.",
      },
      {
        term: "VRRP",
        gloss:
          "한 LAN의 라우터 가운데 가상 IP를 맡을 장비를 광고와 우선순위로 고르는 프로토콜입니다. 현재 버전은 RFC 9568입니다.",
      },
      {
        term: "Active_Down_Interval",
        gloss:
          "백업이 광고 없이 기다리는 시간입니다. 광고 간격의 3배에 우선순위가 높을수록 짧은 Skew_Time을 더한 값입니다.",
      },
      {
        term: "track_script",
        gloss:
          "keepalived가 정해진 간격으로 실행하는 검사입니다. 기본 weight 0이면 fall번 연속 실패한 장비를 FAULT로 만들어 IP를 내려놓게 합니다.",
      },
      {
        term: "스플릿 브레인",
        gloss: "서로 통신하지 못하는 두 노드가 각자 자원을 맡아 같은 일을 하는 상태입니다.",
        slug: "split-brain",
      },
    ],
    chapters: [
      {
        keyword: "가상 IP",
        title: "광고가 끊기면 백업이 IP 넘겨받기",
        scene: "down",
        body: [
          "**VRRP**는 한 LAN의 라우터 가운데 한 대(RFC 9568의 Active 라우터, keepalived의 MASTER)가 **가상 IP**를 맡게 합니다. 마스터는 광고 간격(기본 1초)마다 광고를 보내고, 광고가 끊기면 백업이 넘겨받아 gratuitous ARP를 보냅니다. 클라이언트는 같은 주소로 계속 보냅니다.",
          "이 장면은 한 Docker 브리지 네트워크 위 컨테이너로 흉내 낸 로컬 실행입니다. keepalived 2.3.3을 돌리는 lb1(우선순위 150)과 lb2(100)가 10.78.0.100을 나눠 갖고, 클라이언트는 50ms마다 새 연결로 요청을 보냅니다. lb1의 링크를 끊자 3.00초 뒤 보낸 요청부터 lb2가 응답했고, 그 사이 60건이 실패했습니다. 시각은 장애를 넣은 때부터 잽니다. 요청은 보낸 시각이고, keepalived 상태는 notify 스크립트가 남긴 시각이라 실제 전환보다 늦게 찍힐 수 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "백업이 넘겨받을 때까지 요청이 실패합니다. 그 시간은 광고 간격으로 정해집니다. 그렇다면 광고 간격을 줄이면 어떨까요?",
        },
      },
      {
        keyword: "Active_Down_Interval",
        title: "광고 간격 줄여 빨리 넘겨받기",
        scene: "advert",
        body: [
          "백업은 광고 간격의 3배에 Skew_Time을 더한 시간(**Active_Down_Interval**) 동안 광고를 받지 못하면 넘겨받습니다. Skew_Time은 (256 - 우선순위) x 간격 / 256이므로, 우선순위 100, 간격 1초이면 Active_Down_Interval은 3.61초입니다. 마지막 광고가 링크가 끊기기 전에 왔으므로 이 실행에서는 그보다 일찍 넘겨받았습니다.",
          "RFC 9568은 광고 간격을 센티초 단위로 정하고, keepalived의 advert_int는 0.92 같은 소수도 받습니다. advert_int를 0.1로 두자 Active_Down_Interval은 0.36초가 되었고, 0.30초 뒤 보낸 요청부터 lb2가 응답해 실패는 6건으로 줄었습니다.",
        ],
        note: {
          kind: "cost",
          text: "간격을 10분의 1로 줄이면 광고도 10배로 늘고, 마스터의 광고가 0.36초만 늦어도 백업이 넘겨받습니다. 그런데 광고가 오간다고 서비스도 살아 있을까요?",
        },
      },
      {
        keyword: "track_script",
        title: "서비스가 죽으면 IP 내려놓기",
        scene: "track",
        body: [
          "VRRP 광고는 keepalived가 살아 있다는 뜻일 뿐입니다. lb1의 웹 서버만 SIGKILL로 죽이자 lb1은 광고를 계속 보내며 가상 IP를 놓지 않았고, 그 뒤 요청 155건이 모두 거절되었습니다.",
          "keepalived의 **track_script**는 vrrp_script를 interval마다 실행합니다. 기본 weight 0이면 fall번 연속 실패한 인스턴스가 FAULT로 바뀌어 IP를 내려놓습니다. 웹 서버의 /healthz를 1초마다 묻고 fall 2로 묶자 lb1은 1.24초에 FAULT를 알렸고, 1.58초 뒤 보낸 요청부터 lb2가 응답했습니다. 실패는 31건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "두 장비가 모두 살아 있는데 둘 사이의 광고만 끊기면 어떻게 될까요?",
        },
      },
      {
        keyword: "스플릿 브레인",
        title: "광고가 끊겨 둘 다 마스터 되기",
        scene: "split",
        body: [
          "lb2가 VRRP 광고를 주고받지 못하게 막았습니다(iptables로 프로토콜 112를 버림). 두 장비 모두 클라이언트에는 닿습니다. lb2는 2.92초에 MASTER를 알리고 가상 IP를 가졌고, lb1도 MASTER로 남았습니다(**스플릿 브레인**). 클라이언트와 다른 탐색용 컨테이너에서 가상 IP를 ARP로 조회하자 8번 모두 MAC 두 개가 답했습니다. 클라이언트의 ARP 항목은 3.02초에 lb2로 바뀌었고, 광고를 다시 통하게 하기 전까지 105건을 lb2로 보냈습니다.",
          "이 실행에서는 두 서버가 같은 답을 주어 실패한 요청이 없었습니다. RFC 9568은 마스터가 여럿이면 마스터가 없는 것만큼 혼란스러울 수 있다고 말하고, Pacemaker 문서는 IP 주소가 두 호스트에 올라오면 패킷이 무작위로 한쪽에 가서 그 IP를 쓸 수 없게 된다고 설명합니다. 광고를 다시 통하게 하자 lb2는 더 높은 우선순위의 광고를 듣고 8.32초에 BACKUP으로 돌아갔습니다.",
        ],
        note: {
          kind: "cost",
          text: "VRRP만으로는 상대가 죽었는지 광고가 끊겼는지 구별하지 못합니다. Pacemaker는 응답 없는 노드를 펜싱해 자원을 쓰지 못하게 만든 뒤에 다른 곳에서 시작합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Virtual IP",
        gloss:
          "An IP address tied to no single machine, held by whichever machine is master. Clients keep sending to it when the machine changes.",
      },
      {
        term: "VRRP",
        gloss:
          "A protocol that picks, by advertisements and priority, which router on a LAN holds the virtual IP. The current version is RFC 9568.",
      },
      {
        term: "Active_Down_Interval",
        gloss:
          "How long a backup waits without advertisements: three advertisement intervals plus a Skew_Time that is shorter for a higher priority.",
      },
      {
        term: "track_script",
        gloss:
          "A check keepalived runs at a set interval. With the default weight 0, an instance that fails it fall times in a row goes to FAULT and gives up the IP.",
      },
      {
        term: "Split brain",
        gloss: "Two nodes that cannot reach each other each take the resource and do the same job.",
        slug: "split-brain",
      },
    ],
    chapters: [
      {
        keyword: "Virtual IP",
        title: "The backup takes the IP when advertisements stop",
        scene: "down",
        body: [
          "**VRRP** lets one router on a LAN (the Active Router in RFC 9568, MASTER in keepalived) hold the **virtual IP**. The master sends an advertisement every advertisement interval (1 s by default); when they stop, a backup takes over and sends a gratuitous ARP. Clients keep sending to the same address.",
          "This scene is a local run, emulated with containers on one Docker bridge network. lb1 (priority 150) and lb2 (100) run keepalived 2.3.3 and share 10.78.0.100, and the client sends a request on a new connection every 50 ms. After lb1's link went down, lb2 answered the requests sent from 3.00 s on, and 60 failed in between. Times count from the fault. Requests are timed by when they were sent, and keepalived states by when its notify script logged them, which can be later than the actual change.",
        ],
        note: {
          kind: "limit",
          text: "Requests fail until the backup takes over, and the advertisement interval sets how long that is. So why not shorten the interval?",
        },
      },
      {
        keyword: "Active_Down_Interval",
        title: "Shorten the interval to take over sooner",
        scene: "advert",
        body: [
          "A backup takes over when it has had no advertisement for three intervals plus Skew_Time (the **Active_Down_Interval**). Skew_Time is (256 - priority) x interval / 256, so with priority 100 and a 1 s interval the Active_Down_Interval is 3.61 s. The last advertisement arrived before the link went down, so in this run the takeover came earlier than that.",
          "RFC 9568 sets the advertisement interval in centiseconds, and keepalived's advert_int takes decimals such as 0.92. With advert_int 0.1 the Active_Down_Interval was 0.36 s; lb2 answered the requests sent from 0.30 s on, and only 6 failed.",
        ],
        note: {
          kind: "cost",
          text: "A tenth of the interval means ten times the advertisements, and a master whose advertisements are only 0.36 s late loses the IP. And do advertisements mean the service is alive?",
        },
      },
      {
        keyword: "track_script",
        title: "Give up the IP when the service dies",
        scene: "track",
        body: [
          "A VRRP advertisement only means keepalived is alive. When only lb1's web server was killed with SIGKILL, lb1 kept advertising and kept the virtual IP, and all 155 requests after that were refused.",
          "keepalived's **track_script** runs a vrrp_script every interval. With the default weight 0, an instance whose script fails fall times in a row goes to FAULT and gives up the IP. Tracking a check of the web server's /healthz every second with fall 2, lb1 reported FAULT at 1.24 s, and lb2 answered the requests sent from 1.58 s on. 31 failed.",
        ],
        note: {
          kind: "limit",
          text: "What happens when both machines are alive and only the advertisements between them stop?",
        },
      },
      {
        keyword: "Split brain",
        title: "Both become master when advertisements stop",
        scene: "split",
        body: [
          "lb2 was kept from sending or receiving VRRP advertisements (iptables dropping protocol 112), while clients still reached both. lb2 reported MASTER at 2.92 s and took the virtual IP, and lb1 stayed MASTER (**split brain**). ARP queries for the virtual IP from a probe container, not the client, got answers from two MACs all 8 times. The client's ARP entry switched to lb2 at 3.02 s, and it sent 105 requests to lb2 before the advertisements went through again.",
          "Both servers gave the same answer in this run, so no request failed. RFC 9568 says multiple Active Routers can cause as much disruption as no routers, and the Pacemaker docs say an IP address brought up on two hosts gets packets sent randomly to one or the other, which renders the IP useless. Once the advertisements went through again, lb2 heard the higher priority and went back to BACKUP at 8.32 s.",
        ],
        note: {
          kind: "cost",
          text: "VRRP alone cannot tell a dead peer from lost advertisements. Pacemaker fences an unresponsive node so it cannot run resources before starting them elsewhere.",
        },
      },
    ],
  },
};
