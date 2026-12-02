import { RateLimitingScene } from "@/entities/pattern/catalog/rate-limiting/RateLimitingScene";
import { STORY } from "@/entities/pattern/catalog/rate-limiting/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the rate limiting model. */
export function RateLimitingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <RateLimitingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
