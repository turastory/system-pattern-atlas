import { ChainScene } from "@/entities/pattern/catalog/chain-of-responsibility/ChainScene";
import { STORY } from "@/entities/pattern/catalog/chain-of-responsibility/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the HTTP handler lab. */
export function ChainStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ChainScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
