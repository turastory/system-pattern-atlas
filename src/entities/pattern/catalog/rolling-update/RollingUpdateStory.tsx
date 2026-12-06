import { RollingUpdateScene } from "@/entities/pattern/catalog/rolling-update/RollingUpdateScene";
import { STORY } from "@/entities/pattern/catalog/rolling-update/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded rollouts of a Kubernetes Deployment on k3s. */
export function RollingUpdateStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <RollingUpdateScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
