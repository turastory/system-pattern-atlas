import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/chain-of-responsibility.tsv
// 실행 기록: research/verify/chain-of-responsibility (Go 1.26.0, Caddy 2.11.9, Apple M4 Pro 한 대;
// evidence/verify/chain-of-responsibility)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns: Elements of Reusable Object-Oriented Software가 행위 패턴의 하나로 정리했습니다. 의도는 요청을 처리할 기회를 여러 객체에 주어 보내는 쪽과 받는 쪽의 결합을 피하고, 받는 객체들을 사슬로 엮어 한 객체가 처리할 때까지 요청을 넘기는 것입니다.",
  whenToUse: [
    "누가 요청을 처리할지 보내는 쪽이 몰라도 될 때. GoF는 요청을 처리할 객체가 여럿이고 미리 정해져 있지 않을 때, 받는 쪽을 지정하지 않고 요청을 보내고 싶을 때 이 패턴을 쓰라고 합니다. 받는 쪽 대신 다음 처리자 하나만 알면 됩니다.",
    "공통 검사를 여러 처리 경로 앞에 두고 계속 늘려 갈 때. 이 항목의 Go lab에서 IP 차단 검사를 더하자, 엔드포인트가 검사를 직접 부르는 쪽은 함수 4개가 바뀌고 16줄이 늘었습니다. 사슬 쪽은 새 처리자 1개와 조립 코드 1줄로 끝났습니다.",
    "앞 단계에서 거절해 뒤 단계의 일을 줄여야 할 때. 이 항목의 기록에서 처리자 16개 사슬의 요청은 모두 넘기면 583.9 ns, 첫 처리자가 거절하면 49.03 ns였습니다. Java Servlet의 Filter도 다음 필터를 부르지 않아 요청 처리를 막을 수 있습니다.",
  ],
  whenNotToUse: [
    "모든 요청이 반드시 처리돼야 하는데 끝에서 받을 처리자가 없을 때. GoF는 요청이 아무도 처리하지 않은 채 사슬 끝에 떨어질 수 있다고 경고합니다. 이 항목의 기록에서 마지막 처리자가 없는 Go 사슬은 모르는 경로 20개에 본문이 빈 200을 보냈습니다.",
    "모든 단계가 매번 실행돼야 할 때. 로깅이나 압축처럼 항상 거쳐야 하는 일은 중간에 끝나지 않는 래퍼가 맞습니다. GoF는 데코레이터가 요청을 감싼 구성 요소에 넘기고 그 전후에 일을 더한다고 씁니다.",
    "처리자 순서가 결과를 바꾸는데 그 순서를 한곳에서 볼 수 없을 때. 이 항목의 기록에서 인증과 요청 수 제한의 순서를 바꾸자, 토큰 있는 요청 200개 중 성공한 수가 200개에서 60개로 줄었습니다. Caddyfile은 지시어를 기본 순서로 다시 정렬하므로, 쓴 순서와 실행 순서가 다를 수 있습니다.",
  ],
  cases: [
    {
      title: "Express: 미들웨어와 next()",
      scenario:
        "Express의 미들웨어 함수는 요청과 응답 사이에 등록한 순서대로 실행됩니다. 응답을 끝내지 않는 함수는 next()를 불러 다음 함수에 넘겨야 하고, 그러지 않으면 요청이 걸린 채 남습니다. 404는 모든 미들웨어와 라우트가 응답하지 않았다는 뜻이어서, 문서는 스택 맨 아래에 404 미들웨어를 두라고 안내합니다.",
      sourceLabel: "Express: Using middleware, FAQ",
      sourceUrl: "https://expressjs.com/en/guide/using-middleware.html",
    },
    {
      title: "Java Servlet: Filter와 FilterChain",
      scenario:
        "서블릿 컨테이너는 요청을 필터 사슬에 통과시키고, 각 필터의 doFilter는 FilterChain으로 다음 필터를 부르거나 마지막이면 사슬 끝의 리소스를 부릅니다. 필터는 요청을 다음으로 넘기지 않아 처리를 막을 수도 있습니다.",
      sourceLabel: "Java EE 7 API: javax.servlet.Filter",
      sourceUrl: "https://docs.oracle.com/javaee/7/api/javax/servlet/Filter.html",
    },
    {
      title: "Caddy: HTTP 처리자 사슬과 route",
      scenario:
        "Caddy의 Caddyfile 지시어 다수는 HTTP 처리자 사슬을 만들고, 순서가 중요하므로 어댑터가 기본 순서로 정렬합니다. redir나 file_server 같은 끝 처리자는 응답을 쓰고 다음 처리자를 부르지 않습니다. route 블록은 안의 지시어를 쓴 순서대로 사슬에 넣습니다.",
      sourceLabel: "Caddy documentation: route directive",
      sourceUrl: "https://caddyserver.com/docs/caddyfile/directives/route",
    },
  ],
  alternatives: [
    {
      name: "데코레이터",
      slug: "decorator",
      reason:
        "비교됩니다. 같은 인터페이스로 감싸 넘기는 모양은 같지만, GoF의 데코레이터는 요청을 감싼 구성 요소에 넘기고 사슬의 처리자는 중간에 처리를 끝낼 수 있습니다. 이 차이는 GoF가 직접 비교한 것이 아니라 두 장을 나란히 읽은 해석입니다.",
    },
    {
      name: "옵서버",
      slug: "observer",
      reason:
        "비교됩니다. 둘 다 보내는 쪽과 받는 쪽을 떼어 놓지만, 사슬에서는 한 처리자가 요청을 맡고 옵서버에서는 등록한 모두가 알림을 받습니다.",
    },
    {
      name: "컴포지트",
      slug: "composite",
      reason:
        "함께 씁니다. GoF는 책임 연쇄를 컴포지트와 함께 쓰는 경우가 많고, 이때 구성 요소의 부모가 다음 처리자가 된다고 적습니다.",
    },
  ],
};
