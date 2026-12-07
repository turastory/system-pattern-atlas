import { AntiCorruptionLayerScene } from "@/entities/pattern/catalog/anti-corruption-layer/AntiCorruptionLayerScene";
import { STORY } from "@/entities/pattern/catalog/anti-corruption-layer/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the lab. */
export function AntiCorruptionLayerStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <AntiCorruptionLayerScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
