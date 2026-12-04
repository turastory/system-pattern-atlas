import { CompensatingTransactionScene } from "@/entities/pattern/catalog/compensating-transaction/CompensatingTransactionScene";
import { STORY } from "@/entities/pattern/catalog/compensating-transaction/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the compensation model. */
export function CompensatingTransactionStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <CompensatingTransactionScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
