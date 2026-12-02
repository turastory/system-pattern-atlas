import { BTreeIndexScene } from "@/entities/pattern/catalog/b-tree-index/BTreeIndexScene";
import { STORY } from "@/entities/pattern/catalog/b-tree-index/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed query of the B-tree model. */
export function BTreeIndexStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <BTreeIndexScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
