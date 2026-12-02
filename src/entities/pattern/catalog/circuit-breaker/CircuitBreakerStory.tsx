import { CircuitBreakerScene } from "@/entities/pattern/catalog/circuit-breaker/CircuitBreakerScene";
import { STORY } from "@/entities/pattern/catalog/circuit-breaker/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the circuit breaker model. */
export function CircuitBreakerStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <CircuitBreakerScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
