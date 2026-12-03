import { HedgeScene } from "@/entities/pattern/catalog/hedged-requests/HedgeScene";
import { STORY } from "@/entities/pattern/catalog/hedged-requests/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the hedged requests model. */
export function HedgedRequestsStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <HedgeScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
