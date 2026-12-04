import type { Caption } from "@/entities/pattern/catalog/clustered-index/simulation";
import type { Structure } from "@/snippets/clustered-index/clusteredTable";
import type { Locale } from "@/shared/i18n/locale";

const list = (ids: readonly number[]) => ids.join(", ");

/** Words on the clustered index scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "클러스터드 인덱스 시뮬레이션",
    structure: {
      "pk-index": "orders_pkey",
      heap: "힙",
      "primary-root": "PRIMARY 루트",
      "primary-leaf": "PRIMARY 잎",
      secondary: "customer 인덱스",
    } satisfies Record<Structure, string>,
    dataLane: {
      heap: "힙 페이지 (넣은 순서)",
      clustered: "PRIMARY 잎 페이지 (id 순서)",
    },
    caption: (caption: Caption): string => {
      switch (caption.kind) {
        case "read":
          if (caption.structure === "pk-index")
            return `orders_pkey에서 id ${list(caption.ids)} 찾기`;
          if (caption.structure === "heap")
            return `힙 ${caption.page}쪽에서 id ${list(caption.ids)} 읽기`;
          if (caption.structure === "primary-root") return "PRIMARY 루트 읽기";
          if (caption.structure === "secondary")
            return `customer 인덱스에서 B의 id ${list(caption.ids)} 찾기`;
          return `PRIMARY 잎 ${caption.page}에서 id ${list(caption.ids)} 읽기`;
        case "insert":
          return caption.split ? `id ${caption.id} 넣기, 잎이 차서 나눔` : `id ${caption.id} 넣기`;
        case "cluster-before":
          return "CLUSTER 전: B의 행이 흩어져 있음";
        case "cluster-sorted":
          return "CLUSTER orders USING customer 인덱스";
        case "cluster-later":
          return "새 행 13, 14, 15는 끝에 붙음";
      }
    },
    top: {
      insert: "넣는 순서 8, 3, 11, 6, 1, 10, 4, 12, 2, 7, 9, 5",
      cluster: "고객 B의 주문을 읽는 쿼리가 찾아갈 힙 페이지",
    },
    reads: (count: number) => `페이지 읽기 ${count}번`,
    leaves: (count: number, fill: number) => `잎 ${count}개, 채움 ${fill}%`,
    customerPages: (counts: readonly number[]) => `B가 있는 힙 페이지 ${counts.join(", ")}쪽`,
    run: {
      title: "MySQL 8.4 InnoDB 실행 기록",
      header: (version: string) => `MySQL ${version}, 행 20만 개`,
      lookup: "고객 1명의 100행, 버퍼 풀 페이지 요청",
      idOnly: "SELECT id",
      amount: "SELECT amount",
      width: "customer 인덱스 잎 페이지",
      bigint: "BIGINT 키",
      uuid: "CHAR(36) 키",
      order: "PRIMARY 잎 페이지",
      ascending: "오름차순",
      scrambled: "뒤섞인 순서",
      outcome: "기본 키로 다시 찾고, 키가 길면 보조 인덱스도 큼",
    },
  },
  en: {
    title: "Clustered index simulation",
    structure: {
      "pk-index": "orders_pkey",
      heap: "heap",
      "primary-root": "PRIMARY root",
      "primary-leaf": "PRIMARY leaf",
      secondary: "customer index",
    } satisfies Record<Structure, string>,
    dataLane: {
      heap: "Heap pages (insert order)",
      clustered: "PRIMARY leaf pages (id order)",
    },
    caption: (caption: Caption): string => {
      switch (caption.kind) {
        case "read":
          if (caption.structure === "pk-index")
            return `Find id ${list(caption.ids)} in orders_pkey`;
          if (caption.structure === "heap")
            return `Read id ${list(caption.ids)} from heap page ${caption.page}`;
          if (caption.structure === "primary-root") return "Read the PRIMARY root";
          if (caption.structure === "secondary")
            return `Find B's ids ${list(caption.ids)} in the customer index`;
          return `Read id ${list(caption.ids)} from PRIMARY leaf ${caption.page}`;
        case "insert":
          return caption.split
            ? `Insert id ${caption.id}, the full leaf splits`
            : `Insert id ${caption.id}`;
        case "cluster-before":
          return "Before CLUSTER: B's rows are scattered";
        case "cluster-sorted":
          return "CLUSTER orders USING the customer index";
        case "cluster-later":
          return "New rows 13, 14, 15 go to the end";
      }
    },
    top: {
      insert: "Insert order 8, 3, 11, 6, 1, 10, 4, 12, 2, 7, 9, 5",
      cluster: "Heap pages a query for customer B's orders visits",
    },
    reads: (count: number) => `${count} page reads`,
    leaves: (count: number, fill: number) => `${count} leaves, ${fill}% full`,
    customerPages: (counts: readonly number[]) => `Heap pages with B: ${counts.join(", ")}`,
    run: {
      title: "MySQL 8.4 InnoDB run",
      header: (version: string) => `MySQL ${version}, 200k rows`,
      lookup: "100 rows of one customer, buffer pool page requests",
      idOnly: "SELECT id",
      amount: "SELECT amount",
      width: "customer index leaf pages",
      bigint: "BIGINT key",
      uuid: "CHAR(36) key",
      order: "PRIMARY leaf pages",
      ascending: "ascending",
      scrambled: "scrambled",
      outcome: "Looked up again by key; a long key grows the secondary index",
    },
  },
} as const satisfies Record<Locale, unknown>;
