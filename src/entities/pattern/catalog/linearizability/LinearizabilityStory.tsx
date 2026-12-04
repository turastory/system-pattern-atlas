import { LinearizabilityScene } from "@/entities/pattern/catalog/linearizability/LinearizabilityScene";
import { STORY } from "@/entities/pattern/catalog/linearizability/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one history: a model run or a recorded one. */
export function LinearizabilityStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <LinearizabilityScene history={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
