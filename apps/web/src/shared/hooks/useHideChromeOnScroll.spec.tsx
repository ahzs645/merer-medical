/** @jest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';

import { jumpTo, useHideChromeOnScroll } from './useHideChromeOnScroll';

function Page() {
  const main = useRef<HTMLElement>(null);
  const hidden = useHideChromeOnScroll(main, true, '/settings');
  return (
    <main ref={main}>
      <p>{hidden ? 'Header hidden' : 'Header shown'}</p>
      <div data-testid="list" />
    </main>
  );
}

function openPage() {
  render(<Page />);
  const list = screen.getByTestId('list');
  const moveTo = (top: number) => {
    list.scrollTop = top;
    fireEvent.scroll(list);
  };
  list.scrollTo = (({ top }: ScrollToOptions) =>
    moveTo(top ?? 0)) as typeof list.scrollTo;
  moveTo(0);
  return { list, moveTo };
}

it('hides the header while the reader scrolls down', () => {
  const { moveTo } = openPage();
  moveTo(200);
  expect(screen.getByText('Header hidden')).toBeTruthy();
});

it('keeps the header when a link moves the page, and still follows the reader after', () => {
  const { list, moveTo } = openPage();
  jumpTo(list, 200);
  expect(screen.getByText('Header shown')).toBeTruthy();
  moveTo(300);
  expect(screen.getByText('Header hidden')).toBeTruthy();
});
