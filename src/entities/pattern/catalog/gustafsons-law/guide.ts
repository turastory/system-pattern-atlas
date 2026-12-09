import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/gustafsons-law.tsv
// 실행 기록: research/verify/gustafsons-law (Go 1.26.0, Apple M4 Pro 한 대, go test -bench,
// 다른 작업과 함께 쓴 머신; evidence/verify/gustafsons-law)
export const guide: PatternGuide = {
  origin:
    "John L. Gustafson이 1988년 Communications of the ACM에 실은 Reevaluating Amdahl's Law에서 나왔습니다. 그는 Sandia National Laboratories의 1024 프로세서 결과를 들어 암달의 가정이 대규모 병렬에 맞지 않는다고 주장했고, 스케일드 속도 향상 식은 Sandia의 E. Barsis가 제안했다고 적었습니다.",
  whenToUse: [
    "데이터나 요청이 작업자 수와 함께 늘어나는 일을 볼 때. Gustafson은 더 강한 기계를 받으면 문제가 커지므로 문제 크기가 아니라 실행 시간이 일정하다고 보는 편이 현실적일 수 있다고 씁니다. 이 항목의 로컬 실행(머신 한 대)에서 작업자 6개의 속도 향상은 고정 크기 3.78배, 키운 크기 5.25배였습니다.",
    "병렬 시스템의 확장성을 문제 크기를 키워 잴 때. Gustafson은 속도 향상을 문제 크기를 고정하지 말고 프로세서 수에 맞춰 키워 재야 한다고 씁니다. HPC Wiki는 약한 확장을 프로세서당 문제 크기를 일정하게 두고 재는 방식으로 설명합니다.",
    "직렬 비율을 병렬 실행에서 잴 때. 스케일드 속도 향상 N + (1 - N)s'의 s'는 병렬 시스템에서 잰 직렬 시간의 비율입니다. 이 항목의 로컬 실행(머신 한 대)에서 각 실행의 s'로 계산한 값은 작업자 6개까지 측정과 4.3% 이내였습니다.",
  ],
  whenNotToUse: [
    "문제 크기가 정해져 있을 때. 요청 하나의 응답 시간처럼 크기가 정해진 일은 강한 확장이고, HPC Wiki는 이를 암달의 법칙으로 설명합니다. 이 항목의 로컬 실행(머신 한 대)에서 고정 크기 작업은 작업자 8개에서 4.02배였습니다.",
    "직렬 부분이 문제와 함께 자랄 때. Gustafson은 프로그램 적재, 직렬 병목, 입출력 같은 직렬 부분이 문제 크기와 함께 자라지 않는다는 것을 1차 근사로 둡니다. 이 가정이 깨지면 s'가 작업자 수와 함께 커져 직선이 성립하지 않습니다.",
    "작업자끼리 경합하거나 데이터를 맞춰야 할 때. Holtman과 Gunther는 역행 확장을 예측할 수 있는 것은 USL뿐이라고 쓰고, 완전한 선형 속도 향상은 실제로 얻기 매우 어려웠다고 적습니다. 이 항목의 로컬 실행(머신 한 대)에서도 작업자 8개의 스케일드 속도 향상은 5.75배로, 식의 7.39배보다 22% 낮았습니다.",
  ],
  cases: [
    {
      title: "Sandia: 1024 프로세서에서 1016배에서 1021배",
      scenario:
        "Gustafson은 1024 프로세서 하이퍼큐브에서 직렬 비율 0.4에서 0.8%인 세 응용(켤레 기울기법 보 응력 해석, 유한 차분 표면파 시뮬레이션, 유속 보정 수송 유체 흐름)으로 1021배, 1020배, 1016배를 얻었다고 보고합니다. 병렬 부분은 문제 크기에 맞춰 약 1024배로 커졌고, 같은 기계에서 암달의 식은 직렬 비율 1%에도 91배를 줍니다.",
      sourceLabel: "John L. Gustafson, Reevaluating Amdahl's Law, CACM 31(5) (1988)",
      sourceUrl: "https://course.ece.cmu.edu/~ece600/fall16/references/gustafson.pdf",
    },
    {
      title: "HPL: 메모리에 들어가는 가장 큰 문제로 재기",
      scenario:
        "HPL 벤치마크 FAQ는 메모리에 들어가는 가장 큰 문제 크기를 목표로 하고, 전체 메모리의 80%를 출발점으로 삼으라고 권합니다. 작은 문제에서는 메시지 전달과 인덱싱 오버헤드가 커질 수 있고, HPL은 수백 노드 이상의 큰 문제에서 잘 돌도록 설계됐다고 적었습니다.",
      sourceLabel: "Netlib, HPL Frequently Asked Questions",
      sourceUrl: "https://www.netlib.org/benchmark/hpl/faqs.html",
    },
    {
      title: "HPC Wiki: 강한 확장과 약한 확장을 나눠 재기",
      scenario:
        "HPC Wiki는 문제 크기를 고정하고 프로세서만 늘리는 강한 확장을 암달의 법칙으로, 문제와 프로세서를 함께 늘리는 약한 확장을 Gustafson의 법칙으로 설명합니다. 여러 번 독립적으로 돌려 평균을 내고, 다중 CPU 실행을 기준으로 삼지 말라고 권합니다.",
      sourceLabel: "HPC Wiki, Scaling",
      sourceUrl: "https://hpc-wiki.info/hpc/Scaling",
    },
  ],
  alternatives: [
    {
      name: "암달의 법칙",
      slug: "amdahls-law",
      reason:
        "비교됩니다. 문제 크기를 고정하면 한 프로세서에서 잰 직렬 비율이 속도 향상의 상한을 정합니다. 같은 작업이라면 s'를 한 프로세서 기준으로 바꾼 값으로 두 식이 같은 답을 줍니다.",
    },
    {
      name: "범용 확장성 법칙",
      slug: "universal-scalability-law",
      reason:
        "비교됩니다. Gunther는 Gustafson의 속도 향상을 USL의 따름정리로 보이고, USL은 경합과 일관성 비용으로 처리량이 꺾이거나 줄어드는 구간까지 그립니다.",
    },
    {
      name: "수평 확장과 수직 확장",
      slug: "horizontal-scaling",
      reason:
        "함께 씁니다. 인스턴스를 더할 때 요청도 함께 늘어나는 워크로드는 약한 확장에 가깝습니다. 그 항목의 CPU만 쓰는 실행은 인스턴스 3개에서 2.97배였습니다.",
    },
  ],
};
