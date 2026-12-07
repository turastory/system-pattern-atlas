import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/sticky-session.tsv
// 실행 기록: research/verify/sticky-session (nginx 1.30.8, Envoy 1.36.4, Redis 7.4.12;
// evidence/verify/sticky-session)
export const guide: PatternGuide = {
  whenToUse: [
    "세션이 서버 메모리에 있고 당장 옮길 수 없을 때. 스티키 세션은 앱 코드를 바꾸지 않고 로드 밸런서 설정만으로 같은 사용자를 같은 서버로 보냅니다. 이 항목의 기록에서 nginx sticky cookie를 켜자 GET /me 3,000건 중 401이 2,023건에서 0건이 됐습니다.",
    "서버가 사용자별 상태를 쥐고 이어지는 경험을 줘야 할 때. AWS는 스티키 세션이 상태 정보를 유지하는 서버에 유용하다고 설명합니다. 클라이언트가 쿠키를 지원해야 하고, 쿠키를 읽는 L7 로드 밸런서가 필요합니다.",
    "서버 수가 자주 바뀌지 않을 때. 묶인 사용자는 서버를 빼면 세션을 잃고, 서버를 더해도 옮겨 가지 않습니다. 서버 목록이 고정에 가까울수록 이 비용이 작습니다.",
  ],
  whenNotToUse: [
    "서버를 자주 늘리고 줄일 때. 이 항목의 기록에서 c를 빼자 c에 묶인 94명이 모두 401을 받았고, d를 더하자 d는 2,250건 중 새 사용자의 190건만 받았습니다. AWS는 대상을 크게 늘리면 스티키 세션 때문에 부하가 고르지 않을 수 있다며 쿠키를 만료시켜 다시 묶는 방법을 안내합니다.",
    "많은 사용자가 NAT 주소 하나 뒤에 있는데 주소로 묶을 때. nginx ip_hash는 IPv4 주소의 앞 세 옥텟으로 서버를 고르므로 한 주소의 사용자는 모두 한 서버로 갑니다. 이 항목의 기록에서 300명 중 240명이 한 주소를 쓰자 3,000건 중 2,590건이 한 서버로 갔습니다.",
    "요청이 많은 소수 사용자가 부하를 좌우할 때. Azure는 스티키 세션이 스케일 아웃을 제한하고, 요청이 많은 사용자의 트래픽을 여러 인스턴스에 나눌 수 없다고 설명합니다.",
    "서버가 내려가도 세션을 잃으면 안 될 때. 메모리의 세션은 서버와 함께 사라집니다. Twelve-Factor App은 스티키 세션에 결코 기대지 말고, 세션 상태는 만료 시간을 지원하는 Memcached나 Redis 같은 저장소에 두기 좋다고 설명합니다.",
  ],
  cases: [
    {
      title: "AWS ALB: AWSALB와 애플리케이션 쿠키",
      scenario:
        "Application Load Balancer는 대상 그룹마다 스티키 세션을 켭니다. 기간 기반 고정은 첫 요청을 알고리즘대로 보낸 뒤 대상을 담아 암호화한 AWSALB 쿠키를 만들고, 기간은 1초에서 7일 사이로 정합니다. 쿠키가 등록 해제되거나 비정상인 대상을 가리키면 새 대상을 고르고 쿠키를 고칩니다. 애플리케이션 기반 고정은 앱이 정한 이름의 쿠키를 따라 AWSALBAPP 쿠키를 만듭니다.",
      sourceLabel: "AWS docs: Edit target group attributes, Sticky sessions",
      sourceUrl:
        "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#sticky-sessions",
    },
    {
      title: "nginx: sticky cookie, route, learn과 ip_hash",
      scenario:
        "nginx의 sticky는 cookie, route, learn 세 방법으로 같은 클라이언트를 같은 서버로 보냅니다. cookie는 고른 서버를 nginx가 만든 쿠키에 담고, 지정된 서버가 요청을 처리하지 못하면 묶이지 않은 클라이언트처럼 새 서버를 고릅니다. 1.29.6 전에는 상용 구독에만 있었습니다. ip_hash는 IPv4 주소의 앞 세 옥텟으로 서버를 고르고, 서버를 잠시 뺄 때는 down으로 표시해 해시를 유지하라고 안내합니다.",
      sourceLabel: "nginx docs: ngx_http_upstream_module",
      sourceUrl: "https://nginx.org/en/docs/http/ngx_http_upstream_module.html",
    },
    {
      title: "Envoy: 쿠키 해시와 stateful session",
      scenario:
        "Envoy의 hash_policy cookie는 쿠키 값으로 해시 키를 얻고, 쿠키가 없을 때 ttl이 있으면 그 쿠키를 만들어 줍니다. 이 방식은 해시 기반 로드 밸런서에서만 동작합니다. stateful session 필터는 고른 호스트의 주소를 쿠키에 담아 부하 분산보다 먼저 적용하고, 그 호스트가 없을 때 strict가 false면 기본 부하 분산으로, true면 503으로 끝냅니다.",
      sourceLabel: "Envoy docs: Stateful session filter (v1.36.4)",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/v1.36.4/configuration/http/http_filters/stateful_session_filter",
    },
    {
      title: "Kubernetes: Service의 sessionAffinity",
      scenario:
        "Kubernetes Service는 .spec.sessionAffinity를 ClientIP로 두면 같은 클라이언트 IP의 연결을 매번 같은 파드로 보냅니다. 기본값은 None입니다. 고정을 유지하는 최대 시간은 sessionAffinityConfig.clientIP.timeoutSeconds이고 기본 10800초(3시간)입니다.",
      sourceLabel: "Kubernetes docs: Virtual IPs and Service Proxies, Session affinity",
      sourceUrl: "https://kubernetes.io/docs/reference/networking/virtual-ips/#session-affinity",
    },
  ],
  alternatives: [
    {
      name: "수평 확장과 수직 확장",
      slug: "horizontal-scaling",
      reason:
        "세션을 공용 저장소로 옮겨 서버를 무상태로 만들면 어느 서버든 요청을 받을 수 있습니다. 서버를 더하고 빼는 일이 세션에 영향을 주지 않습니다.",
    },
    {
      name: "일관 해싱",
      slug: "consistent-hashing",
      reason:
        "둘 다 같은 요청을 같은 서버로 보냅니다. 해시는 키로 서버를 계산하고, 쿠키 고정은 고른 서버를 쿠키에 적어 둡니다. 서버를 더하면 해시는 일부 키를 옮기고, 쿠키 고정은 기존 사용자를 그대로 둡니다.",
    },
    {
      name: "부하 분산 알고리즘",
      slug: "lb-algorithms",
      reason:
        "스티키 세션은 처음 묶을 서버를 고를 때만 알고리즘을 씁니다. 그 뒤로는 서버가 바빠도 알고리즘이 끼어들지 못합니다.",
    },
    {
      name: "L4와 L7 로드 밸런서",
      slug: "l4-l7-load-balancer",
      reason:
        "함께 씁니다. 쿠키로 묶으려면 HTTP를 읽는 L7 로드 밸런서가 필요하고, L4에서는 클라이언트 주소로만 묶을 수 있습니다.",
    },
    {
      name: "정상 종료",
      slug: "graceful-shutdown",
      reason:
        "함께 씁니다. 서버를 내리기 전에 새 요청을 다른 서버로 돌리면 진행 중인 요청은 지킬 수 있지만, 그 서버 메모리의 세션은 남지 않습니다.",
    },
  ],
};
