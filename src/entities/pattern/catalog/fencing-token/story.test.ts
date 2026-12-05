import { describe, expect, it } from "vitest";

import {
  LOCK_SCENES,
  recorded,
  TOKEN_SOURCES,
} from "@/entities/pattern/catalog/fencing-token/simulation";
import { STORY } from "@/entities/pattern/catalog/fencing-token/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("fencing-token story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "plain",
      "tokens",
      "fenced",
      "file",
      "txn",
    ]);
  });

  it("quotes the lock runs", () => {
    expect(text(0)).toContain("2초 리스");
    expect(text(0)).toContain("5초 멈췄습니다");
    expect(LOCK_SCENES.plain.finalBody).toBe("A");
    const [a, b] = LOCK_SCENES.fenced.clients;
    expect(text(2)).toContain(`B가 토큰 ${b.token}로 쓴 뒤`);
    expect(text(2)).toContain(`A의 토큰 ${a.token} 쓰기는 ${a.write.result}를`);
    expect(text(2)).toContain(`fence ${LOCK_SCENES.fenced.finalFence}이 남았습니다`);
    const file = LOCK_SCENES.file;
    expect(text(3)).toContain(`토큰 ${file.clients[1].token}로 본문을`);
    expect(text(3)).toContain(`fence ${file.finalFence}을 썼습니다`);
    expect(recorded("etcd-lock/file", "checked", "A").note).toBe("stored fence 0");
    expect(text(4)).toContain(`create revision이 ${LOCK_SCENES.txn.clients[0].token}인지`);
    expect(LOCK_SCENES.txn.finalBody).toBe("B");
  });

  it("quotes the token sources", () => {
    const tokens = (id: string) =>
      TOKEN_SOURCES.find((source) => source.id === id)!.grants.map((grant) => grant.token);
    const [etcdA, etcdB] = tokens("etcd");
    expect(text(1)).toContain(`revision ${etcdA}에, B의 잠금 키는 ${etcdB}에`);
    const [zkA, zkB] = tokens("zk");
    expect(text(1)).toContain(`czxid는 ${zkA}와 ${zkB}`);
    expect(tokens("pg")).toEqual(["1", undefined, "3"]);
    expect(text(1)).toContain("A는 1을 받았고");
    expect(text(1)).toContain("B는 3을 받았습니다");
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
