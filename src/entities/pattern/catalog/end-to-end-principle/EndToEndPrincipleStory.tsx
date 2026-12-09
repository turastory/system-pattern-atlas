import { EndToEndScene } from "@/entities/pattern/catalog/end-to-end-principle/EndToEndScene";
import { STORY } from "@/entities/pattern/catalog/end-to-end-principle/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping a recorded run of the file transfer model. */
export function EndToEndPrincipleStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <EndToEndScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
