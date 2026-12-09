import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/universal-scalability-law.tsv
// 실행 기록: research/verify/universal-scalability-law (Go 1.26.0, Apple M4 Pro 한 대, go test -bench,
// 다른 작업과 함께 쓴 머신; evidence/verify/universal-scalability-law)
export const guide: PatternGuide = {
  whenToUse: [
    "부하 테스트 측정점으로 처리량의 정점을 어림할 때. Gunther는 적어도 측정점 여섯 개 정도의 드문 측정에 회귀로 α와 β를 맞추고, N = sqrt((1 - α)/β)로 최대 처리량이 나올 부하를 어림하라고 설명합니다.",
    "처리량이 꺾이는 모양을 경합과 일관성 비용으로 나눠 말할 때. Gunther는 α를 공유 자원을 기다리거나 줄 서는 경합으로, β를 데이터가 일관되기까지의 지연으로 설명하고, β가 0이 아니면 처리량이 역행한다고 씁니다. 이 항목의 coherent 로컬 실행(머신 한 대)에서 USL의 평균 오차는 3.9%, 암달만 맞춘 오차는 11.0%였습니다.",
    "스레드나 인스턴스 수의 상한을 정할 때. Gunther 등은 memcached 1.2.8의 정점을 약 6.8 스레드로 어림했습니다. 이 항목의 hpa.yaml은 만든 예로, 맞춘 정점 22개보다 낮게 maxReplicas를 16으로 둡니다.",
  ],
  whenNotToUse: [
    "측정점이 몇 개뿐이거나 앞쪽에 몰려 있을 때. 이 항목의 lock 로컬 실행(머신 한 대)을 작업자 1에서 4개로만 맞추자 정점이 없는 곡선이 나왔고, 5개부터의 오차가 최대 124.5%였습니다. Gunther 등의 J2EE 사례에서도 처음 데이터로 어림한 정점 약 12,000명이 더 잰 뒤 약 2,000명이 됐습니다.",
    "계수만 보고 고칠 곳을 정하려 할 때. Holtman과 Gunther는 측정이 보여 주는 영역의 원인을 더 조사하지 않고는 단정할 수 없고, 그 조사는 성능 분석가가 아니라 아키텍트나 엔지니어의 일이라고 씁니다. 이 항목의 lock 로컬 실행(머신 한 대)은 잠금 하나뿐인 코드인데 α 0, β 0.0205로 맞춰졌습니다.",
    "초선형 구간이 계속되리라 보고 외삽할 때. 2011년 글에서 Gunther 등은 USL이 기대는 큐잉 한계가 초선형 확장을 배제한다고 썼습니다. 뒤에 Gunther 등은 Hadoop 측정의 초선형 속도 향상을 USL로 다루면서, 그 이득이 영구 기관처럼 착시라고 설명합니다.",
  ],
  cases: [
    {
      title: "memcached: 정점 약 6.8 스레드와 뮤텍스 분할",
      scenario:
        "Gunther, Subramanyam, Parvu는 memcached 1.2.8, 1.4.1, 1.4.5의 처리량이 모두 6에서 7 스레드에서 정점을 찍는 것을 USL로 맞췄습니다. 1.2.8은 α 0.0255, β 0.0210, 정점 6.8121이었습니다. 캐시 전체를 막던 뮤텍스 하나를 파티션별 뮤텍스로 나누고 통계를 스레드별로 두자, 다른 측정에서 정점이 22 스레드에서 48 스레드로 옮겨 갔습니다.",
      sourceLabel:
        "Gunther, Subramanyam, Parvu, A Methodology for Optimizing Multithreaded System Scalability on Multi-cores (arXiv:1105.4301)",
      sourceUrl: "https://arxiv.org/abs/1105.4301",
    },
    {
      title: "J2EE: 처음 데이터의 정점 12,000명이 2,000명으로",
      scenario:
        "같은 글에서 J2EE 애플리케이션은 사용자 800명까지 거의 선형이었고, 그 데이터로 맞춘 USL은 정점을 약 12,000명으로 어림했습니다. 부하를 더 올려 잰 데이터로 다시 맞추자 정점은 약 2,000명이었습니다. 저자들은 처음 데이터에 JVM의 뒤쪽 한계 정보가 없었다고 설명합니다.",
      sourceLabel:
        "Gunther, Subramanyam, Parvu, A Methodology for Optimizing Multithreaded System Scalability on Multi-cores (arXiv:1105.4301)",
      sourceUrl: "https://arxiv.org/abs/1105.4301",
    },
    {
      title: "WebSphere: 역행하는 벤치마크 처리량",
      scenario:
        "Holtman과 Gunther는 WebSphere 벤치마크 처리량이 역행하는 것을 USL로 맞추고, 그런 음의 투자 수익이 예외가 아니라 흔하다고 씁니다. 부하 20 근처에서 동작이 바뀌는 것을 보였지만, 원인은 구조를 더 조사하지 않고는 단정할 수 없다고 적었습니다.",
      sourceLabel:
        "Holtman and Gunther, Getting in the Zone for Successful Scalability (arXiv:0809.2541)",
      sourceUrl: "https://arxiv.org/abs/0809.2541",
    },
  ],
  alternatives: [
    {
      name: "암달의 법칙",
      slug: "amdahls-law",
      reason:
        "비교됩니다. USL에서 β가 0인 경우입니다. 처리량이 1/α 아래에서 평평해질 뿐 줄지 않아, 이 항목의 coherent 로컬 실행(머신 한 대)에서 평균 오차가 11.0%였습니다.",
    },
    {
      name: "구스타프슨의 법칙",
      slug: "gustafsons-law",
      reason:
        "비교됩니다. Gunther는 암달의 법칙과 Gustafson의 속도 향상이 모두 USL의 따름정리라고 씁니다. 문제 크기를 프로세서 수에 맞춰 키우면 직렬 부분의 비중이 줄어듭니다.",
    },
    {
      name: "수평 확장과 수직 확장",
      slug: "horizontal-scaling",
      reason:
        "함께 씁니다. 인스턴스를 늘릴 때 경합과 일관성 비용으로 처리량이 꺾이는 지점을 USL로 어림합니다.",
    },
  ],
};
