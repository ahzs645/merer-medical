import { useCallback, useEffect, useRef, useState } from 'react';
import {
  unstable_useBlocker as useBlocker,
  useLocation,
  useNavigate,
} from 'react-router-dom';

/**
 * Asks before a page with unsaved typing is left, however it is left: the
 * browser's Back, the phone's back gesture, a link in the navigation, Cancel,
 * or closing the tab.
 *
 * The question is one of the app's own dialogs, which keeps a history entry
 * of its own so that Back closes it (`useCloseOnBack`). That entry sits on top
 * of the page being left, so the navigation is not resumed through the
 * router's blocker: it is replayed once the dialog's entry is gone.
 */
export function useUnsavedChangesGuard({
  isDirty,
  markClean,
}: {
  isDirty: () => boolean;
  /** Called once the reader has chosen to lose what they typed. */
  markClean: () => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [asking, setAsking] = useState(false);
  const attemptRef = useRef<{ action: string } | null>(null);

  const blocker = useBlocker(
    useCallback(
      ({
        currentLocation,
        nextLocation,
        historyAction,
      }: {
        currentLocation: { pathname: string };
        nextLocation: { pathname: string };
        historyAction: string;
      }) => {
        if (currentLocation.pathname === nextLocation.pathname) return false;
        if (!isDirty()) return false;
        attemptRef.current = { action: historyAction };
        return true;
      },
      [isDirty],
    ),
  );
  const targetRef = useRef(blocker.location);
  if (blocker.location) targetRef.current = blocker.location;

  // Back has already moved the browser by the time it is blocked, and the
  // router is moving it forward again. Opening the dialog before that lands
  // would let the returning step close it, so wait until we are back here.
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    let frame = 0;
    let tries = 0;
    const openWhenBack = () => {
      const key = (window.history.state as { key?: string } | null)?.key;
      tries += 1;
      if ((key ?? 'default') === location.key || tries > 30) setAsking(true);
      else frame = window.requestAnimationFrame(openWhenBack);
    };
    frame = window.requestAnimationFrame(openWhenBack);
    return () => window.cancelAnimationFrame(frame);
  }, [blocker.state, location.key]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isDirty()) return;
      event.preventDefault();
      // Chrome before 119 only asks when this is set.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const keepEditing = () => {
    setAsking(false);
    blocker.reset?.();
  };

  const discard = () => {
    const target = targetRef.current;
    const action = attemptRef.current?.action;
    markClean();
    setAsking(false);
    blocker.reset?.();
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      window.removeEventListener('popstate', go);
      if (action === 'POP' || !target) navigate(-1);
      else {
        navigate(target, {
          replace: action === 'REPLACE',
          state: target.state,
        });
      }
    };
    // The dialog takes its own history entry off as it closes; go after that.
    window.addEventListener('popstate', go);
    window.setTimeout(go, 400);
  };

  return { asking, keepEditing, discard };
}
