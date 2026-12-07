import { BlamelessPostmortemScene } from "@/entities/pattern/catalog/blameless-postmortem/BlamelessPostmortemScene";
import { STORY } from "@/entities/pattern/catalog/blameless-postmortem/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: the recorded incident and the follow-ups of its write-ups. */
export function BlamelessPostmortemStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <BlamelessPostmortemScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
