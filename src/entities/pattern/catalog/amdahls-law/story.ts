import type { SceneId } from "@/entities/pattern/catalog/amdahls-law/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/amdahls-law.tsv
// 1장과 5장의 곡선은 식으로 그린 모델입니다. 2장에서 4장의 수치는 research/verify/amdahls-law에서
// 한 머신으로 기록한 로컬 실행입니다(Apple M4 Pro, Go 1.26.0, go test -bench, 10번 중 가장 빠른 값,
// 다른 작업과 함께 쓴 머신).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The model curve or recorded runs the chapter's animation draws. */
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
        term: "직렬 비율",
        gloss: "프로세서 하나로 돌린 실행 시간 중 병렬로 나눌 수 없는 부분이 차지하는 몫 s입니다.",
      },
      {
        term: "속도 향상",
        gloss: "프로세서 하나의 실행 시간을 프로세서 N개의 실행 시간으로 나눈 값입니다.",
      },
      {
        term: "강한 확장",
        gloss: "문제 크기를 그대로 두고 프로세서 수만 늘려 속도 향상을 재는 방식입니다.",
      },
      {
        term: "병렬 효율",
        gloss:
          "속도 향상을 프로세서 수로 나눈 값으로, 프로세서 하나가 제 몫을 얼마나 했는지 보여 줍니다.",
      },
      {
        term: "범용 확장성 법칙",
        gloss:
          "경합 계수에 일관성 비용 계수를 더해, 노드를 늘리면 처리량이 오히려 줄어드는 구간까지 그리는 Gunther의 모델입니다.",
        slug: "universal-scalability-law",
      },
      {
        term: "구스타프슨의 법칙",
        gloss:
          "문제 크기가 프로세서 수에 맞춰 커진다고 보고, 병렬 실행에서 잰 직렬 비율 s'로 속도 향상을 N + (1 - N)s'로 쓰는 법칙입니다.",
        slug: "gustafsons-law",
      },
    ],
    chapters: [
      {
        keyword: "직렬 비율",
        title: "직렬 비율로 속도 향상의 상한 구하기",
        scene: "curves",
        body: [
          "Gene Amdahl은 1967년 AFIPS 학회 논문집에 실은 글에서 프로세서를 늘리는 접근의 한계를 따졌습니다. 논문에는 식이 없고 그림 하나만 있습니다. 그는 데이터 관리 부수 작업이 실행 명령의 40%를 차지하고 순차적이라, 이 부담만으로 처리량의 상한이 순차 처리 속도의 5배에서 7배가 된다고 썼습니다.",
          "흔히 쓰는 식은 이후 저자들이 정리했습니다. Gustafson은 프로세서 하나로 돌린 시간 중 직렬 부분의 몫을 **직렬 비율** s라 하고, 프로세서 N개의 **속도 향상**을 1/(s + (1 - s)/N)으로 씁니다. 프로세서를 무한히 붙여도 1/s를 넘지 못하고, s가 1%이면 프로세서 1024개에서 약 91배입니다.",
          "장면은 이 식으로 그린 모델 곡선입니다. CPU 16개에서 s가 5%이면 9.14배, 20%이면 4.00배, 50%이면 1.88배이고, 각각 20배, 5배, 2배 아래에 머뭅니다.",
        ],
        note: {
          kind: "limit",
          text: "식에 넣을 s는 어디서 얻을까요? 직렬 코드가 항목의 5%라면 s도 5%일까요?",
        },
      },
      {
        keyword: "강한 확장",
        title: "측정한 속도 향상으로 s 맞추기",
        scene: "fit",
        body: [
          "이 장면부터는 한 머신에서 기록한 로컬 실행입니다. Apple M4 Pro(성능 코어 10개, 효율 코어 4개)에서 Go 1.26.0의 go test -bench로 코드 예제의 Job을 CPU 1, 2, 4, 8, 10, 12, 14개에서 10번씩 쟀습니다. 다른 작업이 함께 돌아 1분 부하 평균이 11.60에서 19.16이었고, 다른 프로세스는 시간을 늘리기만 하므로 10번 중 가장 빠른 값을 썼습니다.",
          "Job은 항목 2^24개 중 앞부분을 앞 결과가 있어야 다음을 계산하는 체인으로 고루틴 하나에서 돌리고, 나머지를 CPU 수만큼의 고루틴에 고르게 나눕니다. 문제 크기를 그대로 두고 CPU만 늘리는 이 방식이 **강한 확장**입니다.",
          "체인이 항목의 5%인 Job에서 체인만 따로 잰 시간은 CPU 1개 실행 시간의 20.0%였습니다. 이 비율로 예측하면 CPU 2, 4개에서는 오차가 1.8% 이내였지만, 8개에서는 예측 3.33배에 측정 2.57배로 22.9% 낮았습니다. CPU 2, 4, 8개의 측정값 1.653배, 2.455배, 2.570배에 맞춘 s는 0.2545였고, 이 s의 상한은 3.9배입니다.",
        ],
        note: {
          kind: "limit",
          text: "s는 코드 줄이나 항목 수가 아니라 측정한 시간에서 나옵니다. 그렇다면 직렬 부분이 시간의 절반을 넘으면 CPU를 더할 때 얼마를 얻을까요?",
        },
      },
      {
        keyword: "병렬 효율",
        title: "CPU를 더할수록 줄어드는 몫",
        scene: "returns",
        body: [
          "체인이 항목의 20%인 Job에서 체인은 CPU 1개 실행 시간의 54.7%였습니다. 속도 향상은 CPU 2, 4, 8, 10, 12, 14개에서 1.20배, 1.43배, 1.49배, 1.56배, 1.60배, 1.61배였고, CPU를 4개에서 8개로 늘려 얻은 몫은 0.06배였습니다.",
          "속도 향상을 CPU 수로 나눈 **병렬 효율**은 CPU 4개에서 35.7%, 8개에서 18.6%, 14개에서 11.5%였습니다. CPU 2, 4, 8개로 맞춘 s는 0.6218로 상한 1.61배를 주고, CPU 10, 12, 14개의 측정값은 예측보다 3.2%에서 4.8% 높았고, CPU 14개의 측정값은 이 상한을 조금 넘었습니다. 맞춘 s도 측정에서 나온 어림값입니다. 체인이 항목의 50%인 Job은 CPU 14개에서도 1.17배였습니다.",
          "Amdahl은 순차 처리 속도도 거의 같은 크기로 높이지 않으면 높은 병렬 처리 속도를 얻으려는 노력은 낭비라고 결론지었습니다. 직렬 부분을 줄이면 상한 1/s 자체가 올라갑니다. 인스턴스를 늘리는 [수평 확장](horizontal-scaling)도 직렬 구간이 남아 있으면 같은 상한을 만납니다.",
        ],
        note: {
          kind: "limit",
          text: "직렬 부분이 클수록 CPU가 남습니다. 그렇다면 직렬 체인이 없는 Job은 CPU 수만큼 빨라질까요?",
        },
      },
      {
        keyword: "범용 확장성 법칙",
        title: "직렬 코드 없이도 멈추는 속도 향상",
        scene: "flatten",
        body: [
          "체인이 없는 Job은 CPU 2, 4, 8개에서 1.86배, 3.61배, 5.25배였고, 10, 12, 14개에서는 5.15배, 4.75배, 4.63배로 오히려 줄었습니다. 직렬 코드가 없는데도 CPU 2, 4, 8개에 맞춘 s는 0.0616이었습니다. 기록한 머신은 성능 코어 10개와 효율 코어 4개였고 다른 작업과 함께 썼으며, 이 기록은 원인을 따로 재지 않았습니다.",
          "암달의 식은 같은 프로세서가 추가 비용 없이 일을 나눈다고 봅니다. Amdahl 자신도 메모리를 공유하는 프로세서 두 개는 메모리 충돌 때문에 약 2.2배의 하드웨어로 약 1.8배 성능을 낸다고 계산했습니다. 측정에 맞춘 s에는 직렬 코드뿐 아니라 식에 없는 비용도 함께 들어갑니다.",
          "Gunther의 **범용 확장성 법칙**은 공유 자원을 기다리는 경합 계수 α에 데이터가 일관되기까지의 지연인 일관성 계수 β를 더합니다. β가 0이면 암달의 법칙이 되고, 0이 아닌 β는 부하나 구성을 늘릴수록 측정 처리량이 오히려 줄어드는 역행과 함께 나타납니다.",
        ],
        note: {
          kind: "limit",
          text: "지금까지는 문제 크기를 고정했습니다. CPU가 늘 때 풀려는 문제도 함께 커진다면 기대치는 어떻게 달라질까요?",
        },
      },
      {
        keyword: "구스타프슨의 법칙",
        title: "CPU 수만큼 문제 키우기",
        scene: "scaled",
        body: [
          "Gustafson은 1988년 글에서 암달의 식이 병렬 부분 p가 프로세서 수 N과 무관하다고 가정하는데, 실제로는 거의 그렇지 않다고 썼습니다. 문제 크기가 프로세서 수에 맞춰 커지므로 문제 크기가 아니라 실행 시간을 일정하게 보는 편이 현실적이라고 봅니다. 병렬 시스템에서 잰 직렬 비율 s'로 확장 속도 향상은 N + (1 - N)s'이고, 이것이 **구스타프슨의 법칙**입니다.",
          "장면은 두 식으로 그린 모델 곡선입니다. s가 5%일 때 CPU 16개에서 고정 크기 속도 향상은 9.14배, 확장 속도 향상은 15.25배입니다. 두 식의 s는 재는 실행이 다릅니다. Sandia의 1024 프로세서 하이퍼큐브에서는 직렬 비율 0.4%에서 0.8%인 응용 세 개가 1016배에서 1021배를 냈습니다.",
          "문제 크기가 정해진 일은 암달의 법칙으로, 문제가 프로세서 수와 함께 커지는 일은 구스타프슨의 법칙으로 봅니다. 두 식의 답이 다른 것은 가정이 다르기 때문입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Serial fraction",
        gloss:
          "The share s of the one-processor run time spent in the part that cannot run in parallel.",
      },
      {
        term: "Speedup",
        gloss: "The run time on one processor divided by the run time on N processors.",
      },
      {
        term: "Strong scaling",
        gloss: "Measuring speedup with the problem size held fixed while only the processors grow.",
      },
      {
        term: "Parallel efficiency",
        gloss:
          "Speedup divided by the number of processors: how much of its share each processor delivered.",
      },
      {
        term: "Universal Scalability Law",
        gloss:
          "Gunther's model that adds a coherency coefficient to the contention coefficient, so it also draws the range where throughput falls as nodes are added.",
        slug: "universal-scalability-law",
      },
      {
        term: "Gustafson's law",
        gloss:
          "The law that takes the problem size to grow with the processors and writes the speedup as N + (1 - N)s', with s' the serial fraction measured on the parallel run.",
        slug: "gustafsons-law",
      },
    ],
    chapters: [
      {
        keyword: "Serial fraction",
        title: "The serial fraction sets the ceiling",
        scene: "curves",
        body: [
          "Gene Amdahl questioned the approach of adding processors in a 1967 paper in the AFIPS Conference Proceedings. The paper has no equations and only a single figure. He wrote that data management housekeeping accounts for 40% of the executed instructions and appears sequential, so that overhead alone would place an upper limit on throughput of five to seven times the sequential processing rate.",
          "The usual formula was written down by later authors. Gustafson calls the share of the one-processor time spent in serial parts the **serial fraction** s and writes the **speedup** on N processors as 1/(s + (1 - s)/N). Even infinitely many processors cannot pass 1/s, and at s = 1% 1024 processors give about 91 times.",
          "The scene draws model curves from this formula. On 16 CPUs, s = 5% gives 9.14 times, 20% gives 4.00 times and 50% gives 1.88 times, each staying under 20, 5 and 2 times.",
        ],
        note: {
          kind: "limit",
          text: "Where does the s for the formula come from? If the serial code is 5% of the items, is s 5%?",
        },
      },
      {
        keyword: "Strong scaling",
        title: "Fitting s to measured speedups",
        scene: "fit",
        body: [
          "From this scene on, the numbers are local runs recorded on one machine. On an Apple M4 Pro (10 performance and 4 efficiency cores), go test -bench on Go 1.26.0 timed the code example's Job 10 times each on 1, 2, 4, 8, 10, 12 and 14 CPUs. Other jobs were running, with a one-minute load average of 11.60 before and 19.16 after, and since other processes can only add time, the fastest of the 10 results is used.",
          "The Job runs the first part of its 2^24 items as a chain, where each step needs the previous result, on one goroutine, and splits the rest evenly over as many goroutines as CPUs. Holding the problem size and adding only CPUs is **strong scaling**.",
          "In the Job whose chain is 5% of the items, the chain timed alone took 20.0% of the one-CPU run. Predicting with that share was within 1.8% on 2 and 4 CPUs, but on 8 CPUs it predicted 3.33 times and the run gave 2.57 times, 22.9% lower. Fitted to the measured 1.653, 2.455 and 2.570 times on 2, 4 and 8 CPUs, s was 0.2545, a ceiling of 3.9 times.",
        ],
        note: {
          kind: "limit",
          text: "s comes from measured time, not from lines of code or item counts. Then what does each added CPU buy when the serial part is more than half of the time?",
        },
      },
      {
        keyword: "Parallel efficiency",
        title: "Each added CPU buys less",
        scene: "returns",
        body: [
          "In the Job whose chain is 20% of the items, the chain took 54.7% of the one-CPU run. The speedup on 2, 4, 8, 10, 12 and 14 CPUs was 1.20, 1.43, 1.49, 1.56, 1.60 and 1.61 times, and going from 4 to 8 CPUs bought 0.06 times.",
          "**Parallel efficiency**, the speedup divided by the CPUs, was 35.7% on 4 CPUs, 18.6% on 8 and 11.5% on 14. The s fitted on 2, 4 and 8 CPUs was 0.6218, a ceiling of 1.61 times, and the runs on 10, 12 and 14 CPUs came out 3.2% to 4.8% above its prediction; the run on 14 CPUs passed that ceiling slightly. A fitted s is an estimate from measurements too. The Job whose chain is 50% of the items reached 1.17 times even on 14 CPUs.",
          "Amdahl concluded that the effort expended on achieving high parallel processing rates is wasted unless it is accompanied by achievements in sequential processing rates of very nearly the same magnitude. Shrinking the serial part raises the ceiling 1/s itself. Adding instances through [horizontal scaling](horizontal-scaling) meets the same ceiling while a serial section remains.",
        ],
        note: {
          kind: "limit",
          text: "The larger the serial part, the more CPUs sit idle. Then does a Job with no serial chain speed up with the number of CPUs?",
        },
      },
      {
        keyword: "Universal Scalability Law",
        title: "Speedup that stops without serial code",
        scene: "flatten",
        body: [
          "The Job with no chain reached 1.86, 3.61 and 5.25 times on 2, 4 and 8 CPUs, then fell to 5.15, 4.75 and 4.63 times on 10, 12 and 14. Although it has no serial code, the s fitted on 2, 4 and 8 CPUs was 0.0616. The recording machine had 10 performance and 4 efficiency cores and was shared with other jobs, and this record did not measure the cause separately.",
          "Amdahl's formula assumes identical processors that split the work at no extra cost. Amdahl himself computed that two processors sharing memory need about 2.2 times the hardware for about 1.8 times the performance, because of memory conflicts. An s fitted to measurements takes in costs the formula does not have, not only serial code.",
          "Gunther's **Universal Scalability Law** adds a coherency coefficient β, the delay for data to become consistent, to the contention coefficient α for waiting on shared resources. With β = 0 it reduces to Amdahl's law, and a non-zero β goes with measured throughput that goes retrograde, falling as the load or configuration grows.",
        ],
        note: {
          kind: "limit",
          text: "So far the problem size stayed fixed. How do the expectations change if the problem grows along with the CPUs?",
        },
      },
      {
        keyword: "Gustafson's law",
        title: "Growing the problem with the CPUs",
        scene: "scaled",
        body: [
          "Gustafson wrote in 1988 that Amdahl's expression assumes the parallel part p is independent of the number of processors N, which is virtually never the case. In practice the problem size scales with the number of processors, so it may be most realistic to assume run time, not problem size, is constant. With s' the serial fraction measured on the parallel system, the scaled speedup is N + (1 - N)s', and this is **Gustafson's law**.",
          "The scene draws model curves from the two formulas. At s = 5% on 16 CPUs the fixed-size speedup is 9.14 times and the scaled speedup 15.25 times. The two formulas measure s on different runs. On Sandia's 1024-processor hypercube, three applications with serial fractions of 0.4 to 0.8 percent reached 1016 to 1021 times.",
          "Work of a fixed size is read with Amdahl's law, and work that grows with the processors with Gustafson's law. The two give different answers because they assume different things.",
        ],
      },
    ],
  },
};
