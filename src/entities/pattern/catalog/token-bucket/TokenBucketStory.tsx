import { STORY } from "@/entities/pattern/catalog/token-bucket/story";
import { TokenBucketScene } from "@/entities/pattern/catalog/token-bucket/TokenBucketScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the token bucket model. */
export function TokenBucketStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <TokenBucketScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
