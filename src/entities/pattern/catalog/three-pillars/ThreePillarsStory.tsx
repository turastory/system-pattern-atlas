import { ThreePillarsScene } from "@/entities/pattern/catalog/three-pillars/ThreePillarsScene";
import { STORY } from "@/entities/pattern/catalog/three-pillars/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs of one incident seen through three signals. */
export function ThreePillarsStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ThreePillarsScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
