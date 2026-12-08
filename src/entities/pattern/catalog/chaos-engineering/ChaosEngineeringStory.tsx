import { ChaosEngineeringScene } from "@/entities/pattern/catalog/chaos-engineering/ChaosEngineeringScene";
import { STORY } from "@/entities/pattern/catalog/chaos-engineering/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the chaos-engineering lab. */
export function ChaosEngineeringStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ChaosEngineeringScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
