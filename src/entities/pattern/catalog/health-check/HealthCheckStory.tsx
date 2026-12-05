import { HealthCheckScene } from "@/entities/pattern/catalog/health-check/HealthCheckScene";
import { STORY } from "@/entities/pattern/catalog/health-check/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: Envoy health checks recorded against three backends. */
export function HealthCheckStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <HealthCheckScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
