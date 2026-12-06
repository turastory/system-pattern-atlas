import { KeysetScene } from "@/entities/pattern/catalog/keyset-pagination/KeysetScene";
import { STORY } from "@/entities/pattern/catalog/keyset-pagination/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded page reads. */
export function KeysetPaginationStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <KeysetScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
