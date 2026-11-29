// Stories below the fold rise into place once, when scrolled into view. They
// stay revealed; nothing is tied to the scroll position.
import { DependencyList, RefObject, useLayoutEffect, useRef } from 'react';

export function useScrollReveal(list: RefObject<HTMLElement | null>, deps: DependencyList) {
  const seen = useRef(new WeakSet<Element>());
  useLayoutEffect(() => {
    if (!list.current || document.documentElement.dataset.motion === 'off' || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        seen.current.add(target);
        target.removeAttribute('data-below');
        target.setAttribute('data-revealed', '');
      }
    });
    const waiting = [...list.current.querySelectorAll('.nt-card')]
      .filter((el) => !seen.current.has(el) && el.getBoundingClientRect().top >= window.innerHeight);
    for (const el of waiting) {
      el.setAttribute('data-below', '');
      observer.observe(el);
    }
    return () => {
      observer.disconnect();
      // Never leave a story hidden.
      waiting.forEach((el) => el.removeAttribute('data-below'));
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}
