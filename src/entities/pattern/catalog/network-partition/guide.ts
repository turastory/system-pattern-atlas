import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/network-partition.tsv
// etcd 동작은 research/verify/network-partition의 실제 실행 결과입니다
// (quay.io/coreos/etcd:v3.6.6).
export const guide: PatternGuide = {
  whenToUse: [
    "노드 사이 통신이 끊기거나 일부만 끊길 수 있을 때. Alquraan 등(OSDI 2018)은 25개 분산 시스템에서 네트워크 분할로 생긴 장애 136건을 분석했습니다. 대부분이 데이터 유실, 지운 데이터의 재등장, 잠금 깨짐 같은 치명적인 결과로 이어졌고, 88%는 노드 하나만 떼어 내도 일어났습니다.",
    "원인은 안 보이고 타임아웃만 쌓일 때. Brewer는 실무에서 분할이 통신에 거는 시간 제한이라고 설명합니다. 기록한 etcd 실행에서 다른 멤버와 끊긴 멤버와 docker pause로 멈춘 멤버는 똑같이 3000ms 클라이언트 타임아웃을 냈습니다.",
    "노드마다 클러스터 상태를 다르게 볼 때. 부분 분할에서는 노드들이 어떤 서버가 살아 있는지 서로 다르게 판단합니다. 같은 연구에서 장애의 29%가 부분 분할로 일어났습니다.",
    "리더 선출이나 자동 장애 조치를 쓸 때. 같은 연구에서 리더 선출은 분할 장애의 40%에 관여해 가장 취약했습니다. 가장 흔한 결함은 리더 둘이 동시에 있는 것이었고, 그 결과는 스플릿 브레인 항목에서 다룹니다.",
  ],
  whenNotToUse: [
    "연결이 바로 거부될 때. 프로세스가 죽은 경우입니다. 기록한 실행에서 종료한 멤버로 보낸 PUT은 0.9ms 만에 연결 거부를 받았습니다. 분할이나 일시 정지와 달리 요청이 서버에 닿지 않았다는 것이 확실합니다.",
    "장애 감지기는 조용한데 애플리케이션만 실패할 때. 회색 장애로 봅니다. Huang 등(HotOS 2017)은 감지기가 알아채지 못하는 문제를 애플리케이션이 겪는 차등 관측성을 회색 장애의 핵심 특징으로 꼽습니다.",
  ],
  cases: [
    {
      title: "Cloudflare, 2020년 11월 2일",
      scenario:
        "스위치 하나가 일부만 동작해 etcd 멤버들이 서로 다른 클러스터를 봤습니다. 노드 1은 리더인 노드 3에 닿지 못했지만 노드 2에는 닿았고, 노드 2는 노드 3에 닿았습니다. 노드 1이 선거를 거듭하는 동안 쓰기가 막혔고, 스위치가 약 6분 뒤 회복할 때까지 클러스터는 읽기 전용이었습니다. 이 동안 자동 승격이 일어나 API와 대시보드 가용성에 6시간 33분 동안 영향을 줬습니다.",
      sourceLabel: "Cloudflare Blog: A Byzantine failure in the real world (2020)",
      sourceUrl: "https://blog.cloudflare.com/a-byzantine-failure-in-the-real-world/",
    },
    {
      title: "MongoDB 중재자와 부분 분할",
      scenario:
        "중재자만 양쪽에 닿는 부분 분할에서 리더가 번갈아 바뀌었습니다. 복제본 A와 B 사이가 끊기자 B가 선거를 시작해 이기고, 중재자가 A를 물러나게 합니다. A도 B의 하트비트를 놓쳐 같은 일을 하고, 이 반복은 분할이 풀릴 때까지 이어졌습니다. MongoDB는 선거 중에는 클라이언트 요청을 처리하지 않습니다.",
      sourceLabel:
        "Alquraan et al., An Analysis of Network-Partitioning Failures in Cloud Systems (OSDI 2018)",
      sourceUrl: "https://www.usenix.org/conference/osdi18/presentation/alquraan",
    },
    {
      title: "HDFS 데이터 노드와 단방향 분할",
      scenario:
        "하트비트는 보내지만 요청은 받지 못하는 데이터 노드가 정상으로 취급됐습니다. 한 방향으로만 패킷이 가는 단방향 분할에서는 상태를 알리는 쪽만 살아 있어, 감시하는 쪽이 문제를 보지 못합니다.",
      sourceLabel:
        "Alquraan et al., An Analysis of Network-Partitioning Failures in Cloud Systems (OSDI 2018)",
      sourceUrl: "https://www.usenix.org/conference/osdi18/presentation/alquraan",
    },
  ],
  alternatives: [
    {
      name: "스플릿 브레인",
      slug: "split-brain",
      reason:
        "분할의 대표적인 결과입니다. 양쪽이 서로 죽었다고 보고 각자 리더가 되면 쓰기가 갈라집니다. 쿼럼, 리스, 펜싱 토큰으로 막습니다.",
    },
    {
      name: "타임아웃",
      slug: "timeout",
      reason:
        "분할을 알아채는 수단입니다. etcd 문서는 선거 타임아웃을 멤버 사이 왕복 시간의 10배 이상으로 두라고 권하고, 길수록 리더 장애를 늦게 알아챈다고 설명합니다.",
    },
    {
      name: "선형화 가능성",
      slug: "linearizability",
      reason:
        "분할 중에도 지키려면 소수 쪽은 거절해야 합니다. 기록한 실행에서 끊긴 멤버의 선형화 가능 읽기는 3초 타임아웃까지 답이 없었고, serializable 읽기는 이전 값을 돌려줬습니다.",
    },
    {
      name: "CAP 정리",
      slug: "cap-theorem",
      reason:
        "분할 중에는 일관성과 가용성을 함께 보장할 수 없다는 정리입니다. Gilbert와 Lynch의 증명에서 끊긴 쪽 서버는 틀릴 수 있는 응답을 주거나 끝내 답하지 않는 것 중 하나를 골라야 합니다. Brewer는 이 선택이 타임아웃이 난 순간에 일어나며, 연산을 취소하면 가용성이 줄고 진행하면 불일치를 감수한다고 설명합니다.",
    },
  ],
};
