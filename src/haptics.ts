import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { isNativeApp } from './app-update';

let last = 0;
/** A small tick in the hand. In the app only; `gap` keeps a drag from buzzing constantly. */
export function tick(strong = false, gap = 0): void {
  const now = performance.now();
  if (!isNativeApp() || now - last < gap) return;
  last = now;
  void Haptics.impact({ style: strong ? ImpactStyle.Medium : ImpactStyle.Light }).catch(() => undefined);
}
