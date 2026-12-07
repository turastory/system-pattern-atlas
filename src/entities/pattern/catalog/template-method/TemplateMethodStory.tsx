import { STORY } from "@/entities/pattern/catalog/template-method/story";
import { TemplateMethodScene } from "@/entities/pattern/catalog/template-method/TemplateMethodScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: replays of the recorded import job runs. */
export function TemplateMethodStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <TemplateMethodScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
