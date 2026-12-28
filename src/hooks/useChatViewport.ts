import {useLayoutEffect} from 'react';

/**
 * Fits the chat to the part of a phone screen above the keyboard. iPhones slide the page
 * under the keyboard instead of shrinking it, so the size has to come from visualViewport.
 */
export function useChatViewport() {
  useLayoutEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const root = document.documentElement;
    let tallest = 0;
    let width = 0;
    const fit = () => {
      if (view.scale > 1.01) return; // pinch zoom, not a keyboard
      if (view.width !== width) {
        width = view.width;
        tallest = 0;
      }
      tallest = Math.max(tallest, view.height);
      root.style.setProperty('--chat-top', `${view.offsetTop}px`);
      root.style.setProperty('--chat-height', `${view.height}px`);
      const typing = document.activeElement?.tagName === 'TEXTAREA';
      root.toggleAttribute('data-keyboard', typing && tallest - view.height > 150);
    };
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    return () => {
      view.removeEventListener('resize', fit);
      view.removeEventListener('scroll', fit);
      root.style.removeProperty('--chat-top');
      root.style.removeProperty('--chat-height');
      root.removeAttribute('data-keyboard');
    };
  }, []);
}
