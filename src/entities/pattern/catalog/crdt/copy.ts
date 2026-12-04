import type { Locale } from "@/shared/i18n/locale";

/** Words on the CRDT scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "CRDT 시뮬레이션",
    empty: "비어 있음",
    read: (value: string) => `읽음: ${value}`,
    likes: (total: string) => `좋아요 ${total}`,
    tombstones: (count: number) => `묘비 ${count}`,
    caption: {
      add: (client: string, element: string) => `${client}: ${element} 추가`,
      remove: (client: string, element: string) => `${client}: ${element} 삭제`,
      like: (client: string, by: number) => `${client}: 좋아요 +${by}`,
      merge: (replica: string, repeat: boolean) =>
        repeat ? `${replica}: 같은 상태 다시 병합` : `${replica}: 받은 상태 병합`,
      read: (client: string, replica: string) => `${client} 읽기: ${replica}`,
    },
    outcome: {
      lost: "eggs 추가가 사라짐",
      resurfaced: "합치면 지운 milk가 돌아옴",
      cart: "모두 eggs로 수렴",
      likes: "모두 5로 수렴",
    },
    automerge: {
      title: "Automerge 병합 실행 기록",
      header: "@automerge/automerge 3.5.0, 복제본 A와 B",
      replicas: { A: "A (Alice)", B: "B (Bob)" },
      ops: {
        A: ["milk 삭제", "likes, plainLikes +1 두 번", 'title = "Alice"'],
        B: ["eggs 추가", "likes, plainLikes +1 세 번", 'title = "Bob"'],
      },
      merged: { AB: "merge(A, B)", BA: "merge(B, A)" },
      base: "시작: cart [milk], likes 0, plainLikes 0",
      rows: { cart: "cart", likes: "likes (Counter)", plain: "plainLikes", title: "title" },
      conflict: (value: string, other: string) => `${value}, 충돌 ${other}`,
      editing: "서로 모른 채 각자 변경",
      merging: "서로의 변경을 병합",
      outcome: "두 순서 모두 같은 값, 같은 heads",
    },
  },
  en: {
    title: "CRDT simulation",
    empty: "empty",
    read: (value: string) => `read: ${value}`,
    likes: (total: string) => `likes ${total}`,
    tombstones: (count: number) => `tombstones ${count}`,
    caption: {
      add: (client: string, element: string) => `${client} adds ${element}`,
      remove: (client: string, element: string) => `${client} removes ${element}`,
      like: (client: string, by: number) => `${client} likes +${by}`,
      merge: (replica: string, repeat: boolean) =>
        repeat ? `${replica} merges the same state again` : `${replica} merges a state`,
      read: (client: string, replica: string) => `${client} reads at ${replica}`,
    },
    outcome: {
      lost: "The eggs add is lost",
      resurfaced: "The union brings milk back",
      cart: "All converge on eggs",
      likes: "All converge on 5",
    },
    automerge: {
      title: "Automerge merge run",
      header: "@automerge/automerge 3.5.0, replicas A and B",
      replicas: { A: "A (Alice)", B: "B (Bob)" },
      ops: {
        A: ["remove milk", "likes, plainLikes +1 x2", 'title = "Alice"'],
        B: ["add eggs", "likes, plainLikes +1 x3", 'title = "Bob"'],
      },
      merged: { AB: "merge(A, B)", BA: "merge(B, A)" },
      base: "Start: cart [milk], likes 0, plainLikes 0",
      rows: { cart: "cart", likes: "likes (Counter)", plain: "plainLikes", title: "title" },
      conflict: (value: string, other: string) => `${value}, conflict ${other}`,
      editing: "Each changes its own replica",
      merging: "Each merges the other's changes",
      outcome: "Same value and heads in both orders",
    },
  },
} as const satisfies Record<Locale, unknown>;
