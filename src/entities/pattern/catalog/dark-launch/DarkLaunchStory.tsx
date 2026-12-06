import { DarkLaunchScene } from "@/entities/pattern/catalog/dark-launch/DarkLaunchScene";
import { STORY } from "@/entities/pattern/catalog/dark-launch/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function DarkLaunchStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DarkLaunchScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
