import { AlgoScene } from "@/entities/pattern/catalog/lb-algorithms/AlgoScene";
import { HashScene } from "@/entities/pattern/catalog/lb-algorithms/HashScene";
import { STORY } from "@/entities/pattern/catalog/lb-algorithms/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: runs of the balancing model, and the key remapping scene. */
export function LbAlgorithmsStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "hash" ? <HashScene /> : <AlgoScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
