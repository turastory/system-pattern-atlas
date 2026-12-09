import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/fallacies-distributed.tsv
// 시뮬레이션 기록: research/verify/fallacies-distributed (go test, 가짜 네트워크, 시드 1, 가상 시계;
// evidence/verify/fallacies-distributed)
export const guide: PatternGuide = {
  origin:
    "Arnon Rotem-Gal-Oz의 해설 Fallacies of Distributed Computing Explained에 따르면 1994년 Sun의 Peter Deutsch가 일곱 가지 가정을 적었고, 1997년 James Gosling이 여덟 번째를 더했습니다. 같은 글의 보안 절은 Deutsch가 1991년에 오류를 소개했다고 적고, 마지막 절은 여덟 번째가 6년 뒤인 1997년에 더해졌다고 적어 글 안에서도 연도가 엇갈립니다. Gosling의 웹 페이지는 여덟 가지를 모두 Deutsch의 이름으로 싣고 연도를 적지 않습니다.",
  whenToUse: [
    "원격 호출을 감싸는 클라이언트를 설계할 때. Rotem-Gal-Oz는 호출이 사라질 수 있다고 보고 재시도, 중요한 메시지 확인, 중복 식별이나 멱등 메시지, 순서에 기대지 않기를 준비하라고 씁니다. 이 시뮬레이션에서 타임아웃 없는 클라이언트는 메시지를 2% 잃는 네트워크에서 1,000번 중 38번을 끝없이 기다렸습니다.",
    "결제처럼 부수 효과가 있는 호출을 재시도할 때. AWS Builders' Library는 부수 효과가 있는 API는 멱등성을 제공하지 않으면 재시도하기에 안전하지 않다고 씁니다. 이 시뮬레이션에서 키 없이 재시도한 클라이언트는 1,000번 중 19번을 두 번 결제했습니다.",
    "LAN에서 통과한 설계를 WAN이나 외부 서비스로 옮길 때. Rotem-Gal-Oz는 지연이 LAN에서는 괜찮아도 WAN과 인터넷에서는 빠르게 나빠진다고 씁니다. 이 시뮬레이션에서 항목 100개를 100번에 나눠 가져오면 LAN 모델은 51.80ms, WAN 모델은 4,179.84ms가 걸렸습니다.",
  ],
  whenNotToUse: [
    "목록을 정해진 처방으로 쓸 때. 여덟 가지는 틀리기 쉬운 가정의 목록이고, 타임아웃 값이나 재시도 횟수를 정해 주지 않습니다. Rotem-Gal-Oz도 하드웨어와 소프트웨어 중복은 실패 위험과 필요한 투자를 견주어 정하라고 씁니다.",
    "재시도로 신뢰성 문제가 풀렸다고 볼 때. AWS는 다섯 층이 각각 세 번씩 재시도하면 데이터베이스 부하가 243배가 된다고 씁니다. 이 시뮬레이션에서도 재시도는 완료된 호출의 응답 시간 99번째 백분위수를 58.68ms에서 252.46ms로 늘렸습니다.",
    "여덟 가지에 같은 무게를 둘 때. Rotem-Gal-Oz는 대역폭 오류가 다른 오류만큼 강하지 않다고 보고, 네트워크가 동질적이라는 가정은 오늘날 대부분의 아키텍트가 하지 않는다고 씁니다. 어느 가정이 시스템에 크게 작용하는지는 배포 환경마다 다릅니다.",
  ],
  cases: [
    {
      title: "GitHub 2012: 파티션 뒤 비공개 저장소가 다른 사용자에게 보임",
      scenario:
        "Kingsbury와 Bailis는 공개된 네트워크 장애 사례를 모아, 2012년 9월 GitHub에서 Pacemaker 클러스터가 갈라져 마스터 선출이 조율 없이 동시에 두 번 시도된 사건을 정리했습니다. MySQL과 Redis 사이 데이터가 어긋나 일부 비공개 저장소가 다른 사용자의 대시보드에 보였습니다. 같은 글은 데이터센터 연구에서 하루 평균 장치 5.2개, 링크 40.8개가 고장 났다고 인용합니다.",
      sourceLabel: "Kyle Kingsbury and Peter Bailis, The network is reliable (2013)",
      sourceUrl: "https://aphyr.com/posts/288-the-network-is-reliable",
    },
    {
      title: "Stripe: 재시도해도 한 번만 청구하는 멱등 키",
      scenario:
        "Stripe는 결제 API를 실수로 두 번 부르면 고객에게 두 번 청구된다고 보고, 클라이언트가 Idempotency-Key 헤더로 요청마다 고유한 값을 보내게 합니다. 성공한 요청의 응답이 연결이 끊겨 사라져도 같은 키로 다시 보내면 서버는 저장한 결과를 돌려줍니다. 재시도 간격은 실패 횟수 n에 대해 2^n에 비례해 늘리고 무작위 지터를 더하라고 권합니다.",
      sourceLabel:
        "Brandur Leach, Designing robust and predictable APIs with idempotency, Stripe (2017)",
      sourceUrl: "https://stripe.com/blog/idempotency",
    },
    {
      title: "Amazon: 허용할 거짓 타임아웃 비율로 타임아웃 정하기",
      scenario:
        "AWS Builders' Library는 기다리는 클라이언트가 메모리, 스레드, 연결을 붙잡는다고 보고, 받아들일 거짓 타임아웃 비율(예: 0.1%)을 먼저 정한 뒤 그에 맞는 하위 서비스 지연 백분위수(p99.9)로 타임아웃을 정한다고 씁니다. 재시도는 서버 시간을 더 써서 클라이언트의 성공 확률을 높이는 이기적인 행동이라 지수 백오프와 지터를 함께 씁니다.",
      sourceLabel:
        "Marc Brooker, Timeouts, retries, and backoff with jitter, Amazon Builders' Library (2019)",
      sourceUrl:
        "https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter",
    },
  ],
  alternatives: [
    {
      name: "타임아웃",
      slug: "timeout",
      reason:
        "첫 번째 가정에 대한 기본 대응입니다. gRPC 서비스 설정 정의는 설정과 애플리케이션 어느 쪽도 타임아웃을 정하지 않으면 요청에 기한이 없다고 적습니다.",
    },
    {
      name: "멱등 키",
      slug: "idempotency-key",
      reason:
        "재시도를 안전하게 만듭니다. 이 시뮬레이션에서 키를 붙인 재시도는 중복 결제를 19번에서 0번으로 줄였습니다.",
    },
    {
      name: "네트워크 파티션",
      slug: "network-partition",
      reason:
        "네트워크가 믿을 만하다는 가정이 깨지는 대표적인 사건입니다. 노드들이 서로 통신하지 못하는 무리로 갈라집니다.",
    },
    {
      name: "새는 추상화의 법칙",
      slug: "leaky-abstractions",
      reason:
        "원격 호출을 로컬 호출처럼 감싸도 지연과 실패가 드러납니다. Spolsky는 원격 파일을 로컬 파일처럼 다루는 NFS와 SMB를 새는 추상화의 예로 듭니다.",
    },
  ],
};
