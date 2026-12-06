import { ExpandContractScene } from "@/entities/pattern/catalog/expand-contract/ExpandContractScene";
import { STORY } from "@/entities/pattern/catalog/expand-contract/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs on one PostgreSQL and its replica. */
export function ExpandContractStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ExpandContractScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
