import { Fragment, type ReactNode } from 'react';

/**
 * Puts nodes into a translated sentence: "Contains {drug}." with a `drug`
 * element. The translation decides where each one goes.
 */
export function fillTemplate(
  template: string,
  values: Record<string, ReactNode>,
): ReactNode[] {
  return template.split(/(\{\w+\})/).map((part, index) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    return (
      <Fragment key={index}>
        {name && name in values ? values[name] : part}
      </Fragment>
    );
  });
}
