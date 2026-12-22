import { Transition } from '@headlessui/react';
import { type ComponentProps, useEffect, useRef } from 'react';

/** Longer than any overlay takes to leave, short enough not to be noticed. */
const LONGEST_LEAVE_MS = 500;

/**
 * `Transition.Child` for sheets and dialogs, which always finishes leaving.
 *
 * This version of Headless UI takes an overlay away when the browser reports
 * the end of its closing animation. On a busy phone the browser sometimes
 * skips the animation and reports nothing. The sheet then looked closed while
 * it still lay over the page, invisible, and took every tap. So if the report
 * has not come by the time it must have, this sends it.
 */
export function OverlayTransitionChild(
  props: Omit<
    ComponentProps<typeof Transition.Child>,
    'ref' | 'beforeEnter' | 'beforeLeave'
  >,
) {
  const element = useRef<HTMLDivElement>(null);
  const timer = useRef<number>();
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => cancel, []);

  return (
    <Transition.Child
      {...props}
      ref={element}
      beforeEnter={cancel}
      beforeLeave={() => {
        cancel();
        timer.current = window.setTimeout(
          () => element.current?.dispatchEvent(new Event('transitionend')),
          LONGEST_LEAVE_MS,
        );
      }}
    />
  );
}
