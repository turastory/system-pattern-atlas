import { ConsistentHashingScene } from "@/entities/pattern/catalog/consistent-hashing/ConsistentHashingScene";
import { STORY } from "@/entities/pattern/catalog/consistent-hashing/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded key placements. */
export function ConsistentHashingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ConsistentHashingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
