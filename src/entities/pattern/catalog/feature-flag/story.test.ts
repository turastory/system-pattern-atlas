import { describe, expect, it } from "vitest";

import {
  countSent,
  GRID,
  median,
  rampSteps,
  recorded,
  RUN,
  TIMED,
  usersOnNew,
  usersWithBoth,
} from "@/entities/pattern/catalog/feature-flag/simulation";
import { STORY } from "@/entities/pattern/catalog/feature-flag/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const isError = (r: { readonly status: number }) => r.status >= 500;
const thousands = (n: number) => n.toLocaleString("en-US");

describe("feature-flag story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "release",
      "kill",
      "random",
      "sticky",
      "remote",
      "local",
    ]);
  });

  it("quotes the recorded runs", () => {
    const release = TIMED.release.requests.filter((r) => r.sent > TIMED.release.action.at);
    expect(text(0)).toContain(
      `요청 ${release.length}개 중 ${release.filter((r) => r.variant === "new").length}개`,
    );
    const kill = TIMED.kill;
    expect(text(1)).toContain(`오류는 ${countSent(kill.requests, 0, kill.action.at, isError)}번`);
    expect(text(1)).toContain(
      `${countSent(kill.requests, kill.action.at, Infinity, isError)}번이 더`,
    );
    expect(text(2)).toContain(`200명 중 ${usersWithBoth(GRID.random)}명`);
    expect(text(2)).toContain(
      `${Number(recorded(RUN.random, "new_share", "client").value) * 100}%`,
    );
    expect(text(3)).toContain(`사용자는 ${usersWithBoth(GRID.sticky)}명`);
    expect(text(3)).toContain(
      rampSteps()
        .map((step) => thousands(step.on))
        .join(", "),
    );
    expect(text(3)).toContain(
      `${thousands(Number(recorded(RUN.flagd, "share", "flagd").value))}개`,
    );
    const remote = TIMED.remote;
    expect(text(4)).toContain(`사용자 ${usersOnNew(remote.requests, 0, remote.action.at)}명`);
    const evalMs = median(
      remote.requests.filter((r) => r.sent < remote.action.at).map((r) => r.evalUs),
    );
    expect(text(4)).toContain(`${(evalMs / 1000).toFixed(1)}ms`);
    expect(text(4, "en")).toContain(`${(evalMs / 1000).toFixed(1)} ms`);
    const local = TIMED.local;
    expect(text(5)).toContain(
      `${usersOnNew(local.requests, local.action.at, Infinity)}명이 그대로`,
    );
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
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
