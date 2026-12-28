import {useEffect, useRef, useState} from 'react';

/** Keeps a thread at its newest message, unless the reader has scrolled up. */
export function useStickToBottom() {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [away, setAway] = useState(false);

  const toBottom = (smooth = true) => {
    const el = scroller.current;
    if (!el) return;
    pinned.current = true;
    setAway(false);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({top: el.scrollHeight, behavior: smooth && !calm ? 'smooth' : 'instant'});
  };

  useEffect(() => {
    const el = scroller.current;
    if (!el || !content.current) return;
    let last = 0;
    let paneHeight = 0;
    const onScroll = () => {
      const gap = el.scrollHeight - el.clientHeight - el.scrollTop;
      // Only moving up counts as leaving: our own smooth scroll also passes through here.
      if (gap < 48) pinned.current = true;
      else if (el.scrollTop < last - 2) pinned.current = false;
      last = el.scrollTop;
      setAway(!pinned.current);
    };
    const watch = new ResizeObserver(() => {
      // The keyboard or a taller message box changed the pane: follow at once, without a glide.
      const paneChanged = el.clientHeight !== paneHeight;
      paneHeight = el.clientHeight;
      if (pinned.current) toBottom(!paneChanged);
    });
    watch.observe(el);
    watch.observe(content.current);
    el.addEventListener('scroll', onScroll, {passive: true});
    return () => {
      watch.disconnect();
      el.removeEventListener('scroll', onScroll);
    };
  }, []);

  return {scroller, content, away, toBottom};
}
