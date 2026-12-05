import { FanOutScene } from "@/entities/pattern/catalog/tail-latency-amplification/FanOutScene";
import { RunScene } from "@/entities/pattern/catalog/tail-latency-amplification/RunScene";
import { STORY } from "@/entities/pattern/catalog/tail-latency-amplification/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: runs of the fan-out model, and the recorded fan-out run. */
export function TailLatencyAmplificationStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "run" ? <RunScene /> : <FanOutScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
