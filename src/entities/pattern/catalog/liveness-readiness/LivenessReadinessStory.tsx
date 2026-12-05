import { LivenessReadinessScene } from "@/entities/pattern/catalog/liveness-readiness/LivenessReadinessScene";
import { STORY } from "@/entities/pattern/catalog/liveness-readiness/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: kubelet probes recorded on k3s. */
export function LivenessReadinessStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <LivenessReadinessScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
