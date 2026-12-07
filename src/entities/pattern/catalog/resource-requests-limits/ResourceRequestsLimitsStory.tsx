import { ResourceRequestsLimitsScene } from "@/entities/pattern/catalog/resource-requests-limits/ResourceRequestsLimitsScene";
import { STORY } from "@/entities/pattern/catalog/resource-requests-limits/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying recorded Pods on k3s. */
export function ResourceRequestsLimitsStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ResourceRequestsLimitsScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
