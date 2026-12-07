import type { Locale } from "@/shared/i18n/locale";

/** Words on the incident commander scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "인시던트 지휘관 시뮬레이션",
    thumbTitle: "같은 장애를 각자 대응할 때와 지휘관이 일을 나눌 때의 타임라인",
    person: (name: string) =>
      name === "IC" ? "지휘관" : name === "CL" ? "소통" : `대응 ${name.slice(1)}`,
    minute: (m: number) => `${m}분`,
    mitigatedAt: (m: number) => `${m}분에 완화`,
    conflicts: (n: number) => `충돌 ${n}`,
    duplicate: (n: number) => `중복 ${n}분`,
    legend: { duplicate: "중복 작업", answer: "질문 답변", change: "변경", conflict: "충돌 변경" },
    task: { graphs: "그래프 확인", deploys: "최근 배포 확인", logs: "로그 확인" } as Record<
      string,
      string
    >,
    event: {
      question: (who: string) => `${who}이 상황 질문에 답하는 중`,
      assign: (who: string, task: string) => `${who}에게 ${task} 배정`,
      cause: (who: string) => `${who}이 원인(잘못된 배포)을 찾음`,
      decide: () => "지휘관이 롤백으로 결정",
      change: (who: string, action: string) => `${who}이 ${action} 시작`,
      conflict: (who: string, action: string) => `${who}의 ${action}이 다른 변경과 겹침`,
      handoff: (detail: string) =>
        detail === "brief"
          ? "지휘관 교대, 상황 브리핑"
          : detail === "unclear"
            ? "지휘관이 비어 있음"
            : "새 지휘관이 지휘 확인",
      mitigated: (who: string) => `${who}의 롤백으로 완화`,
    },
    action: { rollback: "롤백", restart: "재시작" } as Record<string, string>,
  },
  en: {
    title: "Incident commander simulation",
    thumbTitle: "Timelines of the same incident handled by freelancers and under a commander",
    person: (name: string) => name,
    minute: (m: number) => `${m} min`,
    mitigatedAt: (m: number) => `mitigated at ${m} min`,
    conflicts: (n: number) => `collisions ${n}`,
    duplicate: (n: number) => `duplicate ${n} min`,
    legend: {
      duplicate: "duplicate work",
      answer: "answering",
      change: "change",
      conflict: "collided change",
    },
    task: { graphs: "the graphs", deploys: "recent deploys", logs: "the logs" } as Record<
      string,
      string
    >,
    event: {
      question: (who: string) => `${who} answers a status question`,
      assign: (who: string, task: string) => `${who} assigned ${task}`,
      cause: (who: string) => `${who} finds the cause (a bad deploy)`,
      decide: () => "the commander decides to roll back",
      change: (who: string, action: string) => `${who} starts a ${action}`,
      conflict: (who: string, action: string) => `${who}'s ${action} collides with another change`,
      handoff: (detail: string) =>
        detail === "brief"
          ? "commander shift change, briefing"
          : detail === "unclear"
            ? "nobody holds command"
            : "the new commander acknowledges",
      mitigated: (who: string) => `mitigated by ${who}'s rollback`,
    },
    action: { rollback: "rollback", restart: "restart" } as Record<string, string>,
  },
} as const satisfies Record<Locale, unknown>;
