import { ClusteredScene } from "@/entities/pattern/catalog/clustered-index/ClusteredScene";
import { InnodbRunScene } from "@/entities/pattern/catalog/clustered-index/InnodbRunScene";
import { STORY } from "@/entities/pattern/catalog/clustered-index/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model runs of the two layouts, and the recorded InnoDB run. */
export function ClusteredIndexStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene:
      chapter.scene === "innodb" ? <InnodbRunScene /> : <ClusteredScene scenario={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
