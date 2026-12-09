import type { SceneId } from "@/entities/pattern/catalog/gustafsons-law/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/gustafsons-law.tsv
// 장면과 수치는 research/verify/gustafsons-law에서 한 머신으로 기록한 로컬 실행입니다
// (Apple M4 Pro, go test -bench, 작업자 1, 2, 4, 6, 8개, 다섯 번의 중앙값, 다른 작업과 함께 쓴 머신).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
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
        term: "강한 확장",
        gloss: "문제 크기를 그대로 두고 프로세서나 작업자 수만 늘려 속도 향상을 재는 방식입니다.",
      },
      {
        term: "암달의 법칙",
        gloss:
          "고정 크기 문제에서 한 프로세서 기준 직렬 비율 s가 속도 향상을 1/(s + (1 - s)/N)로 묶는다는 법칙입니다.",
        slug: "amdahls-law",
      },
      {
        term: "약한 확장",
        gloss: "작업자 하나가 맡는 양을 그대로 두고 작업자 수만큼 문제를 키워 재는 방식입니다.",
      },
      {
        term: "스케일드 속도 향상",
        gloss:
          "키운 문제를 프로세서 하나가 풀 시간과 N개가 푼 시간의 비입니다. N개 실행에서 잰 직렬 비율 s'로 N + (1 - N)s'입니다.",
      },
      {
        term: "범용 확장성 법칙",
        gloss:
          "경합과 일관성 비용 두 계수로 처리량을 그리는 Gunther의 모델로, 암달과 Gustafson의 식을 특수한 경우로 품습니다.",
        slug: "universal-scalability-law",
      },
    ],
    chapters: [
      {
        keyword: "강한 확장",
        title: "같은 문제를 더 많은 작업자로 나누기",
        scene: "fixed",
        body: [
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Apple M4 Pro에서 Go로 짠 작업 하나를 go test -bench로 다섯 번씩 재서 중앙값을 썼고, 다른 작업이 같은 머신을 쓰고 있어 부하 평균이 11.52에서 13.02였고, 다섯 번 사이의 차이가 중앙값보다 큰 점도 있습니다. 작업은 직렬 단계 하나 뒤에 xorshift 7,000번짜리 단위를 작업자에게 고르게 나눕니다.",
          "단위 840개를 그대로 두고 작업자만 늘리는 것이 **강한 확장**입니다. 작업자 1개에서 직렬 단계가 시간의 10.6%였고, 속도 향상은 작업자 2, 4, 6, 8개에서 1.81배, 2.83배, 3.78배, 4.02배였습니다. **암달의 법칙**은 이 직렬 비율 s로 1/(s + (1 - s)/N)을 주고, 작업자 8개에서 4.60배를 예측했습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 s로는 작업자를 끝없이 늘려도 9.5배를 넘지 못합니다. 그런데 작업자가 늘면 풀려는 문제도 함께 커지지 않을까요?",
        },
      },
      {
        keyword: "약한 확장",
        title: "작업자 수만큼 문제 키우기",
        scene: "scaled",
        body: [
          "Gustafson은 1988년 글에서 암달의 식이 병렬 부분이 프로세서 수와 무관하다고 가정하는데, 실제로는 거의 그렇지 않다고 씁니다. 더 큰 기계를 받으면 격자 해상도나 시간 단계를 늘려 문제를 키우므로, 문제 크기가 아니라 실행 시간이 일정하다고 보는 편이 현실적일 수 있다고 봅니다. 프로그램 적재, 직렬 병목, 입출력 같은 직렬 부분은 1차 근사로 문제 크기와 함께 자라지 않는다고 적었습니다.",
          "같은 작업을 작업자마다 단위 840개로 키운 것이 **약한 확장**입니다. 작업자 1, 2, 4, 6, 8개에서 걸린 시간은 10.08ms, 10.14ms, 10.36ms, 10.69ms, 12.97ms였습니다. 8개용 문제를 작업자 1개로 풀면 74.64ms가 걸렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "시간이 거의 같다는 것만으로는 몇 배 빨라졌는지 말할 수 없습니다. 키운 문제의 속도 향상은 어떻게 재야 할까요?",
        },
      },
      {
        keyword: "스케일드 속도 향상",
        title: "키운 문제로 속도 향상 재기",
        scene: "law",
        body: [
          "Gustafson은 병렬 실행에서 잰 직렬 시간 s'와 병렬 시간 p'로, 직렬 프로세서라면 s' + p'N이 걸린다고 봅니다. **스케일드 속도 향상**은 N + (1 - N)s'로, 기울기가 일정한 직선입니다. 그는 이 식을 Sandia의 E. Barsis가 제안했다고 적었습니다.",
          "이 실행에서 키운 문제를 작업자 1개와 N개로 푼 시간의 비는 작업자 2, 4, 6, 8개에서 1.89배, 3.64배, 5.25배, 5.75배였습니다. 각 실행의 s'로 계산한 식은 1.89배, 3.69배, 5.47배, 7.39배로, 작업자 6개까지 오차가 4.3% 이하였습니다. 작업자 8개에서는 걸린 시간이 12.97ms로 늘어 오차가 28.5%였고, 이 기록은 그 원인을 따로 재지 않았습니다.",
          "Gustafson은 Sandia의 1024 프로세서 하이퍼큐브에서 직렬 비율 0.4에서 0.8%인 세 응용으로 1021배, 1020배, 1016배를 얻었다고 보고합니다. 같은 기계에서 암달의 식은 직렬 비율 1%에도 91배를 줍니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 머신에서 4.02배와 5.75배라는 두 답이 나왔습니다. 그렇다면 구스타프슨의 법칙은 암달의 법칙이 틀렸다는 뜻일까요?",
        },
      },
      {
        keyword: "직렬 비율",
        title: "같은 작업을 두 법칙으로 읽기",
        scene: "same-job",
        body: [
          "작업자 6개용으로 키운 작업 하나를 두 번 쟀습니다. 작업자 6개에서는 10.69ms 중 직렬 단계가 10.6%였고, 작업자 1개에서는 56.09ms 중 2.1%였습니다. 같은 직렬 단계가 긴 실행에서는 작은 비율이 됩니다. s'를 한 프로세서 기준으로 바꾸는 식 s'/(s' + (1 - s')N)은 1.9%를 주고, 이 값을 암달의 식에 넣으면 스케일드 속도 향상과 같은 값이 나옵니다.",
          "두 법칙은 직렬 비율을 어느 실행에서 재는지, 문제를 고정하는지가 다릅니다. 요청 하나의 응답 시간처럼 문제 크기가 정해진 일은 강한 확장이고 암달의 법칙을 따릅니다. Gunther는 두 식이 모두 **범용 확장성 법칙**의 따름정리라고 보이고, Holtman과 Gunther는 Gustafson의 선형식이 프로세서 0개에서도 용량을 갖는 비물리적 부작용이 있으며 실제로 완전한 선형 속도 향상을 얻기는 매우 어려웠다고 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Strong scaling",
        gloss:
          "Measuring speedup with the problem size held fixed while the processors or workers grow.",
      },
      {
        term: "Amdahl's law",
        gloss:
          "For a fixed-size problem, the serial fraction s on one processor bounds the speedup to 1/(s + (1 - s)/N).",
        slug: "amdahls-law",
      },
      {
        term: "Weak scaling",
        gloss:
          "Measuring with each worker's share held fixed, so the problem grows with the number of workers.",
      },
      {
        term: "Scaled speedup",
        gloss:
          "The time one processor would need for the grown problem over the time N processors took. With s' measured on the N-processor run it is N + (1 - N)s'.",
      },
      {
        term: "Universal Scalability Law",
        gloss:
          "Gunther's model of throughput from contention and coherency, which contains Amdahl's and Gustafson's formulas as special cases.",
        slug: "universal-scalability-law",
      },
    ],
    chapters: [
      {
        keyword: "Strong scaling",
        title: "Split the same problem over more workers",
        scene: "fixed",
        body: [
          "This scene is a local run recorded on one machine. One Go job ran under go test -bench on an Apple M4 Pro, five times each, and the medians are shown; other jobs were using the same machine (load average 11.52 to 13.02), and at some points the five samples spread wider than the median itself. The job does one serial step, then spreads units of 7,000 xorshift rounds evenly over the workers.",
          "Keeping the 840 units and adding workers is **strong scaling**. On one worker the serial step took 10.6% of the time, and the speedup at 2, 4, 6 and 8 workers was 1.81, 2.83, 3.78 and 4.02 times. **Amdahl's law** gives 1/(s + (1 - s)/N) for that serial fraction s and predicted 4.60 times at 8 workers.",
        ],
        note: {
          kind: "limit",
          text: "With this s, no number of workers passes 9.5 times. But when there are more workers, doesn't the problem usually grow too?",
        },
      },
      {
        keyword: "Weak scaling",
        title: "Grow the problem with the workers",
        scene: "scaled",
        body: [
          "Gustafson wrote in 1988 that Amdahl's formula assumes the parallel part is independent of the number of processors, which is virtually never the case. Given a more powerful machine, users raise grid resolution or the number of timesteps, so it may be more realistic to assume that run time, not problem size, is constant. He found that, as a first approximation, the serial parts such as program loading, serial bottlenecks and I/O do not grow with problem size.",
          "Growing the same job to 840 units per worker is **weak scaling**. At 1, 2, 4, 6 and 8 workers it took 10.08, 10.14, 10.36, 10.69 and 12.97 ms. The problem sized for 8 workers took 74.64 ms on one worker.",
        ],
        note: {
          kind: "limit",
          text: "An almost constant time does not say how much faster the machine got. How should speedup be measured for a grown problem?",
        },
      },
      {
        keyword: "Scaled speedup",
        title: "Measure speedup on the grown problem",
        scene: "law",
        body: [
          "Gustafson takes s' and p', the serial and parallel time spent on the parallel system, and reasons that a serial processor would need s' + p'N. The **scaled speedup** is N + (1 - N)s', a straight line. He credits the formula to E. Barsis at Sandia.",
          "In this run, the grown problem's time on one worker over its time on N workers was 1.89, 3.64, 5.25 and 5.75 at 2, 4, 6 and 8 workers. The formula with each run's s' gave 1.89, 3.69, 5.47 and 7.39, within 4.3% up to 6 workers. At 8 workers the time rose to 12.97 ms and the error was 28.5%; this record did not measure the cause.",
          "Gustafson reports speedups of 1021, 1020 and 1016 for three applications with serial fractions of 0.4 to 0.8 percent on Sandia's 1024-processor hypercube. On the same machine Amdahl's formula gives 91 for a serial fraction of only 1%.",
        ],
        note: {
          kind: "limit",
          text: "The same machine gave two answers, 4.02 and 5.75 times. Does Gustafson's law then mean that Amdahl's law is wrong?",
        },
      },
      {
        keyword: "Serial fraction",
        title: "Read the same job with both laws",
        scene: "same-job",
        body: [
          "One job grown for 6 workers was measured twice. On 6 workers the serial step was 10.6% of 10.69 ms; on one worker it was 2.1% of 56.09 ms. The same serial step is a smaller share of a longer run. Converting s' to one processor with s'/(s' + (1 - s')N) gives 1.9%, and Amdahl's formula with that value returns the scaled speedup.",
          "The two laws differ in which run the serial fraction is measured on and whether the problem is fixed. Work whose size is set, such as the latency of one request, is strong scaling and follows Amdahl's law. Gunther shows both formulas are corollaries of the **Universal Scalability Law**, and Holtman and Gunther write that Gustafson's linear form has an unphysical side effect, non-zero capacity with no processors, and that truly linear speedup has turned out to be extremely difficult in practice.",
        ],
      },
    ],
  },
};
