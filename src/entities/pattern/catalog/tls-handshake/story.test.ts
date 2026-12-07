import { describe, expect, it } from "vitest";

import {
  CONNECTIONS,
  connectionRun,
  replayRun,
} from "@/entities/pattern/catalog/tls-handshake/simulation";
import { STORY } from "@/entities/pattern/catalog/tls-handshake/story";
import { TLS_RUN } from "@/entities/pattern/catalog/tls-handshake/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("tls handshake story", () => {
  it("quotes the model's 200 ms and 150 ms first responses", () => {
    expect(connectionRun(CONNECTIONS.full12).endsAt).toBe(200);
    expect(connectionRun(CONNECTIONS.full13).endsAt).toBe(150);
  });

  it("quotes the recorded run: TLS 1.3 one round trip faster, resumption only helps TLS 1.2", () => {
    const { rows, rttMs } = TLS_RUN;
    const tlsTime = (id: keyof typeof rows) => rows[id].appconnectMs - rows[id].connectMs;
    expect(Math.round(tlsTime("tls2-new") / rttMs)).toBe(2);
    expect(Math.round(tlsTime("tls3-new") / rttMs)).toBe(1);
    expect(Math.round(tlsTime("tls2-resumed") / rttMs)).toBe(1);
    expect(Math.round(tlsTime("tls3-resumed") / rttMs)).toBe(1);
    expect(Math.round(rows.keepalive.firstByteMs / rttMs)).toBe(1);
  });

  it("shows the replayed early data answered twice", () => {
    expect(replayRun().messages.filter((item) => item.lines.at(-1) === "200 OK")).toHaveLength(2);
    expect(TLS_RUN.early.replayed.status).toBe(200);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
