import { describe, expect, it } from "vitest";

import {
  firstLeader,
  handoverMs,
  nextLeader,
  recorded,
  runRows,
  SCENES,
} from "@/entities/pattern/catalog/leader-election/simulation";
import { STORY } from "@/entities/pattern/catalog/leader-election/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const seconds = (ms: number) => (ms / 1000).toFixed(1);
const range = (ttl: number) => {
  const all = [1, 2, 3].map((k) => handoverMs(`kill/ttl${ttl}/${k}`));
  return [seconds(Math.min(...all)), seconds(Math.max(...all))];
};

describe("leader-election story", () => {
  it("plays every chapter's recorded run", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "plain",
      "lease",
      "ttl",
      "resign",
      "pause",
      "kube",
    ]);
    for (const chapter of STORY.ko.chapters) expect(SCENES[chapter.scene]).toBeDefined();
  });

  it("quotes the key race without a lease", () => {
    const leader = firstLeader("plain").node;
    expect(text(0)).toContain(`먼저 만든 ${leader}가 리더`);
    expect(nextLeader("plain")).toBeUndefined();
    expect(recorded("plain", "key_le-plain").value).toBe(leader);
    expect(text(0)).toContain("8초 동안 아무도");
  });

  it("quotes the lease and TTL runs", () => {
    expect(recorded("kill/ttl5/1", "lease_ttl").value).toBe("5");
    expect(text(1)).toContain(
      `${seconds(handoverMs("kill/ttl5/1"))}초 뒤 ${nextLeader("kill/ttl5/1")!.node}가`,
    );
    const [lo2, hi2] = range(2);
    const [lo5, hi5] = range(5);
    const [lo10, hi10] = range(10);
    expect(text(2)).toContain(`TTL 2초는 ${lo2}초에서 ${hi2}초`);
    expect(text(2)).toContain(`5초는 ${lo5}초에서 ${hi5}초`);
    expect(text(2)).toContain(`10초는 ${lo10}초에서 ${hi10}초`);
  });

  it("quotes the resign and release runs", () => {
    expect(text(3)).toContain(`${handoverMs("resign")}ms 뒤 ${nextLeader("resign")!.node}가`);
    expect(text(3)).toContain(`${seconds(handoverMs("k8s-release"))}초였습니다`);
  });

  it("quotes the paused etcd leader", () => {
    const stepDown = recorded("pause", "step_down");
    const resumed = recorded("pause", "event", { value: "resumed" }).tMs;
    expect(text(4)).toContain(`${seconds(nextLeader("pause")!.tMs)}초 뒤 c2가`);
    expect(text(4)).toContain(`${Math.round(stepDown.tMs - resumed)}ms 만에 물러났습니다`);
    expect(
      runRows("pause").some((row) => row.metric === "work" && row.node === "c1" && row.tMs > 0),
    ).toBe(false);
  });

  it("quotes the client-go runs", () => {
    const run = "k8s-pause";
    const resumed = recorded(run, "event", { value: "resumed" }).tMs;
    const stopped = recorded(run, "stopped_leading", { node: "c1" }).tMs;
    expect(text(5)).toContain(`${seconds(handoverMs(run))}초 뒤 c3가`);
    expect(text(5)).toContain(`${seconds(stopped - resumed)}초 뒤에야`);
    expect(recorded(run, "is_leader", { node: "c1", value: "false" }).tMs - resumed).toBeLessThan(
      100,
    );
    expect(text(5)).toContain(`${seconds(handoverMs("k8s-kill"))}초였습니다`);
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
