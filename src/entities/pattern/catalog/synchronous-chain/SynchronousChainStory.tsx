import { ChainScene } from "@/entities/pattern/catalog/synchronous-chain/ChainScene";
import { STORY } from "@/entities/pattern/catalog/synchronous-chain/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one request through the services and the recorded numbers. */
export function SynchronousChainStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ChainScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
