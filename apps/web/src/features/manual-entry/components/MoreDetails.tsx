import { useEffect, useState, type ReactNode } from 'react';

/**
 * The fields most entries never need, folded away under one line. Opens by
 * itself when a saved record already uses one of them.
 */
export function MoreDetails({
  label,
  defaultOpen = false,
  children,
}: {
  label: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [opened, setOpened] = useState(defaultOpen);
  // A record being edited fills its fields after the first render.
  useEffect(() => {
    if (defaultOpen) setOpened(true);
  }, [defaultOpen]);
  return (
    <details
      open={opened}
      onToggle={(event) => setOpened(event.currentTarget.open)}
      className="rounded-md border border-gray-200 bg-gray-50 px-4"
    >
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary-700">
        {label}
      </summary>
      <div className="grid gap-4 pb-4">{children}</div>
    </details>
  );
}
