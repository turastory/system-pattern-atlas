import { BadConfigPushScene } from "@/entities/pattern/catalog/bad-config-push/BadConfigPushScene";
import { STORY } from "@/entities/pattern/catalog/bad-config-push/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the config push model. */
export function BadConfigPushStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <BadConfigPushScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
