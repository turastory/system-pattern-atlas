import { LeakyBucketScene } from "@/entities/pattern/catalog/leaky-bucket/LeakyBucketScene";
import { STORY } from "@/entities/pattern/catalog/leaky-bucket/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the leaky bucket model. */
export function LeakyBucketStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <LeakyBucketScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
