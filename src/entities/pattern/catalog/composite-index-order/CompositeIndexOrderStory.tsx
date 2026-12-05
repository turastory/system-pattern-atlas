import { IndexOrderScene } from "@/entities/pattern/catalog/composite-index-order/IndexOrderScene";
import { RunScene } from "@/entities/pattern/catalog/composite-index-order/RunScene";
import { STORY } from "@/entities/pattern/catalog/composite-index-order/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model runs of queries on two column orders, then the recorded runs. */
export function CompositeIndexOrderStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "run" ? <RunScene /> : <IndexOrderScene scenario={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
