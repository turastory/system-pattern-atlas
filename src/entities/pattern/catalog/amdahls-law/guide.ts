import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/amdahls-law.tsv
// 실행 기록: research/verify/amdahls-law (go test -bench, Go 1.26.0, Apple M4 Pro 한 대,
// 다른 프로세스와 함께 쓴 기계; evidence/verify/amdahls-law)
export const guide: PatternGuide = {
  origin:
    "Gene Amdahl이 1967년 AFIPS 학회 논문집 30권에 실은 「Validity of the Single Processor Approach to Achieving Large Scale Computing Capabilities」에서 나왔습니다. 논문에는 식이 없고 그림 하나만 있습니다. Amdahl은 데이터 관리 부수 작업이 실행 명령의 40%를 차지하고 순차적이라, 이 부담만으로 처리량의 상한이 순차 처리 속도의 5배에서 7배가 된다고 썼습니다. 흔히 쓰는 식 1 / (s + (1 - s) / n)은 Gustafson 같은 이후 저자들이 정리한 형태입니다.",
  whenToUse: [
    "병렬화로 얻을 속도 향상의 상한을 어림할 때. Gustafson은 직렬 비율이 s이면 프로세서를 무한히 붙여도 최대 속도 향상이 1/s라고 설명합니다. 이 로컬 실행에서 직렬 체인이 한 CPU 시간의 20.0%인 Job을 CPU 2, 4, 8개에서 재어 맞춘 s는 0.2545였고, 이 s의 상한은 3.9배입니다.",
    "CPU나 인스턴스를 더 붙일지 정할 때. 직렬 부분이 남아 있으면 하나를 더할 때마다 얻는 몫이 줄어듭니다. 이 로컬 실행에서 직렬 체인이 한 CPU 시간의 54.7%인 Job은 CPU 4개에서 1.43배, 8개에서 1.49배, 14개에서 1.61배였습니다.",
    "어디를 먼저 빠르게 할지 고를 때. Amdahl은 순차 처리 속도도 거의 같은 크기로 높이지 않으면 높은 병렬 처리 속도를 얻으려는 노력이 낭비라고 결론지었습니다. 직렬 부분을 줄이는 일은 1/s라는 상한 자체를 올립니다.",
  ],
  whenNotToUse: [
    "작업 크기가 프로세서 수와 함께 커질 때. Gustafson은 실제로는 문제 크기가 프로세서 수에 맞춰 커지므로 실행 시간을 일정하게 보는 편이 현실적이라고 씁니다. Sandia의 1024 프로세서 하이퍼큐브에서 직렬 비율 0.4%에서 0.8%인 응용 세 개가 1016배에서 1021배를 냈습니다.",
    "프로세서가 서로 다르거나 조정 비용이 클 때. 이 법칙은 같은 프로세서가 추가 비용 없이 일을 나눈다고 봅니다. Amdahl 자신도 메모리를 공유하는 프로세서 두 개는 메모리 충돌 때문에 2.2배의 하드웨어로 약 1.8배 성능을 낸다고 계산했습니다. 이 로컬 실행에서는 직렬 체인이 없는 Job도 CPU 8개에서 5.25배, 14개에서 4.63배에 그쳤습니다. 기록한 머신은 성능 코어 10개와 효율 코어 4개였고 다른 작업과 함께 썼습니다.",
    "코드 줄이나 항목 수로 직렬 비율을 정할 때. s는 프로세서 하나로 돌린 실행 시간에서 직렬 부분이 차지하는 몫입니다. 이 로컬 실행에서 항목의 5%인 직렬 체인이 한 CPU 실행 시간의 20.0%를 차지했습니다.",
  ],
  cases: [
    {
      title: "Amdahl 1967: 데이터 관리 부수 작업이 처리량을 5배에서 7배로 묶기",
      scenario:
        "Amdahl은 약 10년 동안 데이터 관리 부수 작업이 실행 명령의 40%로 거의 일정했고, 그 성격이 순차적이라 병렬 처리로 줄이기 어렵다고 봤습니다. 부수 작업을 별도 프로세서에 맡겨도 이 부담만으로 처리량의 상한이 순차 처리 속도의 5배에서 7배라고 결론지었습니다.",
      sourceLabel: "Amdahl, Validity of the Single Processor Approach (AFIPS, 1967)",
      sourceUrl:
        "https://www3.cs.stonybrook.edu/~rezaul/Spring-2019/CSE613/reading/Amdahl-1967.pdf",
    },
    {
      title: "Amdahl 1967: 메모리를 공유하는 프로세서 두 개가 1.8배에 그치기",
      scenario:
        "Amdahl은 프로세서 두 개를 메모리를 공유하게 나란히 두면 교차 스위칭까지 약 2.2배의 하드웨어가 들고, 메모리 충돌로 두 연산 가운데 하나가 4분의 1만큼 길어져 성능은 약 1.8배라고 계산했습니다. 가격 대비 성능은 2.0으로 오르는 대신 0.8로 떨어집니다.",
      sourceLabel: "Amdahl, Validity of the Single Processor Approach (AFIPS, 1967)",
      sourceUrl:
        "https://www3.cs.stonybrook.edu/~rezaul/Spring-2019/CSE613/reading/Amdahl-1967.pdf",
    },
    {
      title: "Sandia 1988: 1024 프로세서에서 1016배에서 1021배",
      scenario:
        "Gustafson은 Sandia의 1024 프로세서 하이퍼큐브에서 직렬 비율 0.4%에서 0.8%인 응용 세 개가 빔 응력 해석 1021배, 표면파 시뮬레이션 1020배, 유체 흐름 1016배를 냈다고 보고합니다. 고정 크기 문제라면 s = 1%에서도 1024 프로세서의 속도 향상은 약 91배이지만, 이 응용들은 프로세서 수에 맞춰 문제를 키웠습니다.",
      sourceLabel: "Gustafson, Reevaluating Amdahl's Law (CACM, 1988)",
      sourceUrl: "https://course.ece.cmu.edu/~ece600/fall16/references/gustafson.pdf",
    },
  ],
  alternatives: [
    {
      name: "수평 확장과 수직 확장",
      slug: "horizontal-scaling",
      reason: "함께 봅니다. 직렬 구간이 남아 있으면 인스턴스를 늘려도 속도 향상에 상한이 있습니다.",
    },
    {
      name: "구스타프슨의 법칙",
      slug: "gustafsons-law",
      reason:
        "비교됩니다. 문제 크기를 고정하느냐 프로세서 수에 맞춰 키우느냐에 따라 병렬화 기대치가 달라집니다.",
    },
    {
      name: "범용 확장성 법칙",
      slug: "universal-scalability-law",
      reason:
        "비교됩니다. USL은 암달의 경합 항에 조정 비용 항을 더해 처리량이 오히려 줄어드는 구간까지 설명합니다.",
    },
  ],
};
