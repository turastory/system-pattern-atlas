import { CoveringScene } from "@/entities/pattern/catalog/covering-index/CoveringScene";
import { RunScene } from "@/entities/pattern/catalog/covering-index/RunScene";
import { STORY } from "@/entities/pattern/catalog/covering-index/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model runs of one query on different indexes, then the recorded runs. */
export function CoveringIndexStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "run" ? <RunScene /> : <CoveringScene scenario={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
