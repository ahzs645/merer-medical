import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { forwardRef, type ReactNode } from 'react';

/**
 * One line that opens to show the rest, for what a page should offer without
 * drawing. What is inside stays mounted while it is closed, so a half-filled
 * form survives being folded away.
 */
export const Disclosure = forwardRef<
  HTMLDetailsElement,
  {
    title: ReactNode;
    /** Shown on the line itself, for what must be known without opening. */
    note?: ReactNode;
    children: ReactNode;
    className?: string;
  }
>(function Disclosure({ title, note, children, className = '' }, ref) {
  return (
    <details ref={ref} className={`group/more ${className}`}>
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-3 rounded-md py-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="text-primary-700 block text-sm font-semibold">
            {title}
          </span>
          {note ? (
            <span className="block text-sm text-gray-600">{note}</span>
          ) : null}
        </span>
        <ChevronDownIcon
          className="h-5 w-5 shrink-0 text-gray-400 group-open/more:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="pb-1 pt-2">{children}</div>
    </details>
  );
});

/** Open every fold around an element, so that a link to it can show it. */
export function openDisclosuresAround(element: Element) {
  for (
    let details = element.closest('details');
    details;
    details = details.parentElement?.closest('details') ?? null
  ) {
    details.open = true;
  }
}
