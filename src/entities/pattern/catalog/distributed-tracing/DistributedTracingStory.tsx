import { RunScene } from "@/entities/pattern/catalog/distributed-tracing/RunScene";
import { STORY } from "@/entities/pattern/catalog/distributed-tracing/story";
import { TracingScene } from "@/entities/pattern/catalog/distributed-tracing/TracingScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: charts of the recorded runs around three model waterfalls. */
export function DistributedTracingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene:
      chapter.scene === "metrics" || chapter.scene === "overhead" ? (
        <RunScene scene={chapter.scene} />
      ) : (
        <TracingScene scene={chapter.scene} />
      ),
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
