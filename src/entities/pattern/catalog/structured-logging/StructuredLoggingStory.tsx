import { StructuredLoggingScene } from "@/entities/pattern/catalog/structured-logging/StructuredLoggingScene";
import { STORY } from "@/entities/pattern/catalog/structured-logging/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs of local logging experiments. */
export function StructuredLoggingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <StructuredLoggingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
