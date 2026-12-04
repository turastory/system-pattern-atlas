import type { ClientName } from "@/entities/pattern/catalog/causal-consistency/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the causal consistency scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "인과적 일관성 시뮬레이션",
    clients: { Alice: "Alice", Bob: "Bob", Carol: "Carol" } satisfies Record<ClientName, string>,
    keys: { post: "질문", reply: "답글", title: "제목" } as Record<string, string>,
    thumbKeys: { post: "질문", reply: "답글" },
    nothing: "없음",
    read: (values: string) => `읽음: ${values}`,
    caption: {
      write: (client: string, key: string) => `${client} 쓰기: ${key}`,
      read: (client: string, replica: string) => `${client} 읽기: ${replica}`,
      arrive: (key: string, replica: string) => `${key} 도착: ${replica}`,
      held: (key: string, replica: string) => `${key} 대기: ${replica}`,
    },
    outcome: {
      violation: "질문 없이 답글을 봄",
      ordered: "원인이 먼저 보임",
      diverged: "복제본 값이 갈림",
      converged: (value: string) => `모두 ${value}로 수렴`,
    },
    mongo: {
      title: "MongoDB 인과적 세션 실행 기록",
      header: "MongoDB 8.0.38, m3는 fsyncLock으로 복제 멈춤",
      lanes: { write: "Bob m1", read: "Bob m3" },
      locked: "m3 멈춤",
      insert: "insert 답글",
      plain: "세션 없이 find: 없음",
      timeout: "세션 find: 2초 초과",
      waited: "세션 find: 답글",
      unlock: "unlock",
      span: (seconds: string) => `${seconds}초`,
      outcome: "세션 읽기는 m3가 따라올 때까지 기다림",
    },
  },
  en: {
    title: "Causal consistency simulation",
    clients: { Alice: "Alice", Bob: "Bob", Carol: "Carol" } satisfies Record<ClientName, string>,
    keys: { post: "question", reply: "reply", title: "title" } as Record<string, string>,
    thumbKeys: { post: "post", reply: "reply" },
    nothing: "nothing",
    read: (values: string) => `read: ${values}`,
    caption: {
      write: (client: string, key: string) => `${client} writes the ${key}`,
      read: (client: string, replica: string) => `${client} reads at ${replica}`,
      arrive: (key: string, replica: string) => `${key} reaches ${replica}`,
      held: (key: string, replica: string) => `${key} waits at ${replica}`,
    },
    outcome: {
      violation: "Reply seen without the question",
      ordered: "Causes seen first",
      diverged: "Replicas disagree",
      converged: (value: string) => `All converge on ${value}`,
    },
    mongo: {
      title: "MongoDB causal session run",
      header: "MongoDB 8.0.38, m3 replication stopped by fsyncLock",
      lanes: { write: "Bob m1", read: "Bob m3" },
      locked: "m3 locked",
      insert: "insert reply",
      plain: "find, no session: none",
      timeout: "session find: over 2 s",
      waited: "session find: reply",
      unlock: "unlock",
      span: (seconds: string) => `${seconds} s`,
      outcome: "The session read waits for m3",
    },
  },
} as const satisfies Record<Locale, unknown>;
