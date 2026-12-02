import { DuplicateProcessingScene } from "@/entities/pattern/catalog/duplicate-processing/DuplicateProcessingScene";
import { STORY } from "@/entities/pattern/catalog/duplicate-processing/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the model. */
export function DuplicateProcessingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DuplicateProcessingScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
