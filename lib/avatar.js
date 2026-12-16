// A cartoon avatar per person (owner only for now, 2026-11-26: "a different nerdy cartoon-like avatar for each user";
// then "4, funny faces, nerdy, all male"). DiceBear's Adventurer style (art by Lisa Wischofsky, CC BY 4.0), drawn on
// this server from the person's id: the same id always gives the same face, and no id leaves the app. Narrowed to
// short hair, glasses always (no sunglasses), the funny mouths and eyes, no earrings; a third get a moustache,
// freckles or a birthmark. Backgrounds in the app's soft tones.
import { createAvatar } from '@dicebear/core';
import { adventurer } from '@dicebear/collection';

export const AVATAR_CREDIT = 'Adventurer, Lisa Wischofsky (CC BY 4.0)';
const NERD = {
  glasses: ['variant02', 'variant03', 'variant04', 'variant05'], glassesProbability: 100,
  mouth: ['variant11', 'variant12', 'variant14', 'variant15', 'variant16', 'variant17', 'variant22', 'variant23', 'variant24', 'variant25', 'variant26', 'variant27', 'variant28'],
  eyes: ['variant01', 'variant02', 'variant03', 'variant08', 'variant15', 'variant16', 'variant17', 'variant18', 'variant19', 'variant20', 'variant22', 'variant23'],
  hair: Array.from({ length: 19 }, (_, i) => `short${String(i + 1).padStart(2, '0')}`),
  earringsProbability: 0, features: ['mustache', 'freckles', 'birthmark'], featuresProbability: 35,
  backgroundColor: ['d9d3f7', 'c9cdf5', 'e3dcfb', 'cfe8dd', 'f3e3b5', 'f6d6c8'], backgroundType: ['solid'],
};
const cache = new Map();
/** The SVG for this id (kept in memory: a few KB each). */
export function avatarSvg(id) {
  let svg = cache.get(id);
  if (!svg) {
    svg = createAvatar(adventurer, { seed: String(id), ...NERD }).toString();
    if (cache.size > 2000) cache.clear();
    cache.set(id, svg);
  }
  return svg;
}
