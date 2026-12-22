import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { PropsWithChildren, ReactNode } from 'react';

type SettingsSectionProps = PropsWithChildren<{
  /** Title shown in the card header. */
  title: string;
  /** Anchor id so the page can scroll to this section via `#id`. */
  id?: string;
  /** Optional supporting copy shown under the title. */
  description?: string;
  /** Optional control rendered at the end of the header row (e.g. a link). */
  action?: ReactNode;
  /**
   * Draw only the title until it is pressed. A link to `#id`, or to anything
   * inside, opens it (see SettingsTab).
   */
  folded?: boolean;
}>;

/**
 * A single settings section rendered as a card. Gives every group on the
 * Settings page a consistent header, padding, and visual separation.
 */
export function SettingsSection({
  title,
  id,
  description,
  action,
  folded = false,
  children,
}: SettingsSectionProps) {
  const card =
    'scroll-mt-20 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm [&_[id]]:scroll-mt-20';
  const heading = (
    <>
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-base font-extrabold text-gray-900">
          {title}
        </h2>
        {action ? <div className="flex-shrink-0">{action}</div> : null}
        {folded ? (
          <ChevronDownIcon
            className="h-5 w-5 flex-shrink-0 text-gray-500 group-open/section:rotate-180"
            aria-hidden="true"
          />
        ) : null}
      </div>
      {description ? (
        <p className="mt-0.5 max-w-xl text-sm text-gray-600">{description}</p>
      ) : null}
    </>
  );

  if (folded) {
    return (
      <details id={id} className={`group/section ${card}`}>
        <summary className="focus-visible:outline-primary cursor-pointer list-none px-5 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
          {heading}
        </summary>
        <div className="border-t border-gray-100 px-5 py-4">{children}</div>
      </details>
    );
  }

  return (
    <section id={id} className={card}>
      <div className="border-b border-gray-100 px-5 py-3">{heading}</div>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}
