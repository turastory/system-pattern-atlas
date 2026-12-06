import { ModelScene } from "@/entities/pattern/catalog/percentiles/ModelScene";
import { RunScene } from "@/entities/pattern/catalog/percentiles/RunScene";
import { STORY } from "@/entities/pattern/catalog/percentiles/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: two runs of the latency model, then charts of the recorded runs. */
export function PercentilesStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene:
      chapter.scene === "mean" || chapter.scene === "sorted" ? (
        <ModelScene scene={chapter.scene} />
      ) : (
        <RunScene scene={chapter.scene} />
      ),
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
