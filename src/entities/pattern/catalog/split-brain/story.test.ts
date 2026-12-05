import { describe, expect, it } from "vitest";

import {
  demotedAt,
  promoted,
  recorded,
  runRows,
  SCENES,
} from "@/entities/pattern/catalog/split-brain/simulation";
import { STORY } from "@/entities/pattern/catalog/split-brain/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const seconds = (ms: number) => (ms / 1000).toFixed(1);
const event = (run: string, value: string) => recorded(run, "event", { value }).tMs;
const value = (run: string, metric: string, node: string) => recorded(run, metric, { node }).value;
const writes = (run: string, node: string, result: (value: string) => boolean) =>
  runRows(run).filter((row) => row.metric === "write" && row.node === node && result(row.value));

describe("split-brain story", () => {
  it("plays every chapter's recorded run", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "split",
      "merge",
      "minReplicas",
      "quorum",
      "lease",
      "fence",
    ]);
    for (const chapter of STORY.ko.chapters) expect(SCENES[chapter.scene]).toBeDefined();
  });

  it("quotes the unguarded Redis run", () => {
    const run = "redis-unguarded";
    const cut = event(run, "cut off");
    expect(text(0)).toContain(`${seconds(promoted(run).at - cut)}초 뒤 r3`);
    expect(text(0)).toContain(`쓰기 ${value(run, "acked_writes", "c1")}건`);
    expect(text(0)).toContain(`쓰기 ${value(run, "acked_writes", "c2")}건`);
    expect(text(1)).toContain(`${seconds(demotedAt(run) - event(run, "healed"))}초 뒤 r1`);
    expect(value(run, "c1_keys_present", "sb-r3")).toBe("0");
    expect(value(run, "c1_keys_present", "sb-r1")).toBe("0");
    expect(text(1)).toContain(`c1이 쓴 ${value(run, "acked_writes", "c1")}건은 하나도 없었고`);
  });

  it("quotes the min-replicas-to-write run", () => {
    const run = "redis-min-replicas";
    const refused = writes(run, "c1", (v) => v.startsWith("NOREPLICAS"));
    expect(text(2)).toContain(`분할 ${seconds(refused[0]!.tMs - event(run, "cut off"))}초 뒤`);
    expect(text(2)).toContain(`그 전 ${value(run, "acked_writes", "c1")}건`);
    expect(value(run, "c1_keys_present", "sb-r3")).toBe("0");
    const c2Refused = writes(run, "c2", (v) => v.startsWith("NOREPLICAS"));
    expect(text(2)).toContain(`쓰기 ${c2Refused.length}건을 같은 오류로`);
    expect(Math.max(...c2Refused.map((row) => row.tMs))).toBeLessThan(
      recorded(run, "role", { node: "sb-r2", value: "replica of sb-r3 (link up)" }).tMs,
    );
  });

  it("quotes the etcd quorum run", () => {
    const run = "etcd-quorum";
    const cut = event(run, "cut off");
    const elected = recorded(run, "status", { node: "sb-e3", value: "sb-e3@3" }).tMs;
    const stepDown = recorded(run, "status", { node: "sb-e1", value: "none@2" }).tMs;
    expect(text(3)).toContain(`${seconds(elected - cut)}초 뒤 e3`);
    expect(text(3)).toContain(`e1은 ${seconds(stepDown - cut)}초 뒤`);
    expect(text(3)).toContain(`쓰기 ${writes(run, "a", () => true).length}번은 모두`);
    expect(writes(run, "a", (v) => v === "OK")).toHaveLength(0);
    expect(value(run, "a_keys_present", "sb-e2")).toBe("0");
    expect(text(3)).toContain(`${value(run, "acked_writes", "b")}건이 성공했고`);
    expect(text(3)).toContain(`${value(run, "b_keys_present", "sb-e2")}건이 남았습니다`);
    expect(writes(run, "b", (v) => v === "client timeout")[0]!.note).toBe("put b:1 through sb-e2");
  });

  it("quotes the lock runs", () => {
    expect(text(4)).toContain("2초 리스");
    expect(text(4)).toContain("5초 멈췄습니다");
    expect(value("fencing/nofence", "final_body", "store")).toBe("A");
    const fence = "fencing/fence";
    expect(text(5)).toContain(`토큰 ${value(fence, "acquired", "B")}로 쓴 뒤`);
    expect(text(5)).toContain(`토큰 ${value(fence, "acquired", "A")} 쓰기는 UPDATE 0`);
    expect(text(5)).toContain(`fence ${value(fence, "final_fence", "store")}가 남았습니다`);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords).toHaveLength(STORY.ko.keywords.length);
  });
});
