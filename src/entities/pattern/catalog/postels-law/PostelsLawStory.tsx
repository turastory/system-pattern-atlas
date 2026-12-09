import { PostelsLawScene } from "@/entities/pattern/catalog/postels-law/PostelsLawScene";
import { STORY } from "@/entities/pattern/catalog/postels-law/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping a recorded run of the sender and receiver model. */
export function PostelsLawStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <PostelsLawScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
