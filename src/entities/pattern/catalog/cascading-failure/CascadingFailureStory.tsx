import { CascadeScene } from "@/entities/pattern/catalog/cascading-failure/CascadeScene";
import { STORY } from "@/entities/pattern/catalog/cascading-failure/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the cascading failure model. */
export function CascadingFailureStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <CascadeScene run={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
