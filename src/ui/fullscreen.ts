/**
 * The full screen switch in the settings. It is not a saved setting: a browser only
 * allows full screen after a tap, and Esc can end it at any time.
 */
export function bindFullscreen(box: HTMLInputElement, signal: AbortSignal): void {
  const sync = (): void => {
    box.checked = !!document.fullscreenElement;
  };
  if (!document.fullscreenEnabled) {
    // iPhone Safari, for one, cannot put a page in full screen.
    box.disabled = true;
    box.title = 'Trình duyệt này không hỗ trợ toàn màn hình';
    return;
  }
  box.addEventListener('change', () => {
    const request = box.checked ? document.documentElement.requestFullscreen() : document.exitFullscreen();
    // A refusal leaves the switch showing what is really on screen.
    request.catch(sync);
  }, { signal });
  document.addEventListener('fullscreenchange', sync, { signal });
  sync();
}
