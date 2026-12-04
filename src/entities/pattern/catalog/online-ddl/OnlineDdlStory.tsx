import { OnlineDdlScene } from "@/entities/pattern/catalog/online-ddl/OnlineDdlScene";
import { STORY } from "@/entities/pattern/catalog/online-ddl/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function OnlineDdlStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <OnlineDdlScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
