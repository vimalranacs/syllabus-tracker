export const QUICK_JUMP_EVENT = 'ro:quick-jump';

/** Open the global quick-jump palette from anywhere in the app. */
export function openQuickJump(): void {
  window.dispatchEvent(new Event(QUICK_JUMP_EVENT));
}
