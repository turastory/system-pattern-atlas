import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/dns-resolution.tsv
// 실행 기록: research/verify/dns-resolution (BIND 9.20, Unbound 1.26, Go 1.26, JDK 21 로컬 실행;
// evidence/verify/dns-resolution)
export const guide: PatternGuide = {
  whenToUse: [
    "쓰고 있는 레코드의 주소를 바꿀 때. 리졸버는 바꾸기 전에 캐시한 답을 TTL이 끝날 때까지 돌려줍니다. Route 53 문서는 쓰고 있는 이름의 설정을 바꿀 때 300초 같은 짧은 TTL을 먼저 두고, 새 설정을 확인한 뒤 늘리라고 권합니다.",
    "새 이름을 만들기 전에 그 이름이 조회됐을 수 있을 때. RFC 2308에 따라 리졸버는 NXDOMAIN을 SOA의 MINIMUM과 SOA TTL 중 작은 값 동안 캐시합니다. 이 항목의 로컬 실행에서 이름을 추가한 뒤 8.15초 동안 리졸버는 계속 NXDOMAIN으로 답했습니다.",
    "JVM처럼 조회 결과를 따로 캐시하는 런타임을 쓸 때. Java의 networkaddress.cache.ttl은 보안 관리자가 없으면 구현마다 다르고, OpenJDK 21의 기본값은 30초입니다. AWS SDK for Java 문서는 5초로 두라고 권합니다.",
    "Kubernetes 파드에서 클러스터 밖 이름을 자주 조회할 때. 파드의 resolv.conf는 ndots:5와 검색 도메인 3개를 씁니다. 이 항목의 로컬 실행에서 Go 리졸버는 api.app.test 한 번에 8번, 끝에 점을 찍은 이름에 2번 물었습니다.",
  ],
  whenNotToUse: [
    "몇 초 안에 모든 클라이언트를 옮겨야 할 때. 리졸버 캐시와 클라이언트 캐시가 각자 TTL 동안 옛 주소를 씁니다. 같은 LAN 안이라면 가상 IP 장애 조치가 캐시를 기다리지 않습니다.",
    "인스턴스가 자주 생기고 사라지는 목록을 DNS 캐시로만 나눌 때. 리졸버는 빠진 인스턴스를 TTL 동안 계속 돌려줍니다. 레지스트리의 변경을 바로 받는 서비스 디스커버리가 더 맞습니다.",
    "TTL을 아주 짧게 두면 해결된다고 볼 때. Route 53 문서는 TTL을 길게 두면 리졸버가 묻는 횟수와 요금이 줄어든다고 설명합니다. 거꾸로 짧게 두면 질의와 요금이 늘어납니다. TTL은 리졸버가 지키는 값이라 JVM처럼 따로 캐시하는 클라이언트에는 닿지 않습니다.",
  ],
  cases: [
    {
      title: "Kubernetes: 파드의 resolv.conf와 ndots:5",
      scenario:
        "kubelet은 파드마다 resolv.conf를 만들고, 검색 목록에 파드의 네임스페이스와 클러스터 도메인을 넣고 options ndots:5를 둡니다. dnsPolicy를 정하지 않으면 ClusterFirst가 쓰이고, dnsConfig의 options로 ndots를 바꿀 수 있습니다.",
      sourceLabel: "Kubernetes docs: DNS for Services and Pods",
      sourceUrl: "https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/",
    },
    {
      title: "Kubernetes: NodeLocal DNSCache",
      scenario:
        "노드마다 DaemonSet으로 DNS 캐시를 띄워, 파드가 같은 노드의 캐시에 묻게 합니다. kube-proxy의 DNAT와 conntrack을 거치지 않아 conntrack 경합을 줄이고, 네거티브 캐싱을 다시 켜 CoreDNS로 가는 질의를 줄일 수 있다고 설명합니다.",
      sourceLabel: "Kubernetes docs: Using NodeLocal DNSCache in Kubernetes Clusters",
      sourceUrl: "https://kubernetes.io/docs/tasks/administer-cluster/nodelocaldns/",
    },
    {
      title: "Amazon Route 53: SOA의 최소 TTL과 네거티브 캐싱",
      scenario:
        "Route 53은 NXDOMAIN과 NODATA를 캐시할 시간을 SOA 레코드의 최소 TTL과 SOA 레코드의 TTL 중 작은 값으로 둡니다. 문서는 이 값을 늘리면 질의 요금이 줄지만, 지운 레코드를 다시 만들면 그동안 사용자가 그 자원에 닿지 못한다고 경고합니다.",
      sourceLabel:
        "Route 53 docs: NS and SOA records that Route 53 creates for a public hosted zone",
      sourceUrl: "https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/SOA-NSrecords.html",
    },
    {
      title: "AWS SDK for Java: JVM의 DNS 캐시 TTL",
      scenario:
        "JVM은 DNS 조회 결과를 정해진 TTL 동안 캐시합니다. 일부 Java 설정에서는 JVM을 재시작할 때까지 DNS 항목을 갱신하지 않습니다. AWS는 리소스의 IP가 바뀌면 다시 조회하도록 networkaddress.cache.ttl을 5초로 두라고 권합니다.",
      sourceLabel: "AWS SDK for Java docs: Set the JVM TTL for DNS name lookups",
      sourceUrl: "https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/jvm-ttl-dns.html",
    },
  ],
  alternatives: [
    {
      name: "DNS 장애 조치",
      slug: "dns-failover",
      reason:
        "DNS 조회 위에서 동작합니다. 헬스 체크로 레코드를 바꾸므로 전환 속도가 리졸버의 TTL에 묶입니다.",
    },
    {
      name: "서비스 디스커버리",
      slug: "service-discovery",
      reason:
        "인스턴스 목록이 자주 바뀔 때 씁니다. DNS 기반 디스커버리는 이 항목의 캐시를 그대로 겪고, 레지스트리를 직접 지켜보는 방식은 캐시를 거치지 않습니다.",
    },
    {
      name: "가상 IP 장애 조치",
      slug: "virtual-ip-failover",
      reason:
        "같은 LAN 안에서 주소를 옮길 때 씁니다. 이름이 가리키는 주소는 그대로 두므로 DNS 캐시를 기다리지 않습니다.",
    },
  ],
};
