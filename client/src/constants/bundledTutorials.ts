/**
 * Bundled tutorial GIFs (assets/tutorials/) - lightweight, autoplay, loop.
 * Add files and register `require` entries per drill key.
 */

export const BUNDLED_TUTORIAL_GIFS: Record<string, number> = {
  pace: require('../../assets/tutorials/pace.gif'),
  'high-knees': require('../../assets/tutorials/physical-high-knees.gif'),
  burpees: require('../../assets/tutorials/physical-burpees.gif'),
  jump: require('../../assets/tutorials/physical-jump.gif'),
};

export function getBundledTutorialGif(drillKey: string): number | undefined {
  return BUNDLED_TUTORIAL_GIFS[drillKey];
}
