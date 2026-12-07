import { GameDayScene } from "@/entities/pattern/catalog/game-day/GameDayScene";
import { STORY } from "@/entities/pattern/catalog/game-day/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded experiment (or, first, its plan). */
export function GameDayStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <GameDayScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
