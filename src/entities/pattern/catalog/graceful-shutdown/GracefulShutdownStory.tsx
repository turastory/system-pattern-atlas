import { GracefulShutdownScene } from "@/entities/pattern/catalog/graceful-shutdown/GracefulShutdownScene";
import { STORY } from "@/entities/pattern/catalog/graceful-shutdown/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded Pod deletions on k3s. */
export function GracefulShutdownStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <GracefulShutdownScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
