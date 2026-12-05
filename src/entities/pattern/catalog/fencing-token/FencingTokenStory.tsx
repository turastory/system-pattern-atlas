import { FencingTokenScene } from "@/entities/pattern/catalog/fencing-token/FencingTokenScene";
import { STORY } from "@/entities/pattern/catalog/fencing-token/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function FencingTokenStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <FencingTokenScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
