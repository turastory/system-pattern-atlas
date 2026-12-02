import { NeighborScene } from "@/entities/pattern/catalog/noisy-neighbor/NeighborScene";
import { STORY } from "@/entities/pattern/catalog/noisy-neighbor/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the noisy neighbor model. */
export function NoisyNeighborStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <NeighborScene run={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
