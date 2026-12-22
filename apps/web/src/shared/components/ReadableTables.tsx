import { ReactNode, useLayoutEffect, useRef } from 'react';

/** Narrower than this per column, text wraps every word or two. */
const COMFORTABLE_COLUMN = 96;

const text = (cell: Element) =>
  (cell.textContent || '').replace(/\s+/g, ' ').trim();

/**
 * The column headings of a table whose every value sits under exactly one of
 * them, or undefined. Merged cells, nested tables and uneven rows are left
 * alone: putting a heading beside the wrong value in a medical table is worse
 * than having to scroll it.
 */
export function columnHeadings(table: HTMLTableElement) {
  const [head, ...body] = Array.from(table.rows);
  if (!head || body.length === 0 || table.tFoot) return undefined;
  const headings = Array.from(head.cells);
  const isHeadingRow =
    head.parentElement === table.tHead ||
    headings.every((cell) => cell.tagName === 'TH');
  if (!isHeadingRow || (table.tHead && table.tHead.rows.length > 1)) {
    return undefined;
  }
  const regular = [head, ...body].every(
    (row) =>
      row.cells.length === headings.length &&
      Array.from(row.cells).every(
        (cell) =>
          cell.colSpan === 1 &&
          cell.rowSpan === 1 &&
          !cell.querySelector('table'),
      ),
  );
  const labels = headings.map(text);
  return regular && labels.every(Boolean) ? labels : undefined;
}

/** Lays each row out as a block when the table is too narrow for its columns. */
export function arrangeTable(table: HTMLTableElement, width: number) {
  const headings = columnHeadings(table);
  const columns = headings?.length || 0;
  if (!headings || columns < 3 || width >= columns * COMFORTABLE_COLUMN) {
    table.removeAttribute('data-stacked');
    return;
  }
  // Table elements lose their meaning to a screen reader once they are no
  // longer laid out as a table, so say what they are.
  table.setAttribute('role', 'table');
  Array.from(table.rows).forEach((row, rowIndex) => {
    row.parentElement?.setAttribute('role', 'rowgroup');
    row.setAttribute('role', 'row');
    Array.from(row.cells).forEach((cell, index) => {
      cell.setAttribute('role', rowIndex === 0 ? 'columnheader' : 'cell');
      if (rowIndex === 0) return;
      cell.setAttribute('data-label', headings[index]);
      cell.toggleAttribute(
        'data-empty',
        !text(cell) && !cell.querySelector('img,svg'),
      );
    });
  });
  table.setAttribute('data-stacked', '');
}

/**
 * Tables the app did not write — hospital documents, HTML files, assistant
 * replies — made readable at any width. One that is too narrow for its columns
 * shows each row as a block with the heading beside every value; one that
 * cannot be rearranged safely scrolls, with a shaded edge where more is hidden.
 */
export function ReadableTables({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Every render: the text inside can change without this component knowing.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const arrange = () => {
      const style = getComputedStyle(element);
      const width =
        element.clientWidth -
        (parseFloat(style.paddingLeft) || 0) -
        (parseFloat(style.paddingRight) || 0);
      if (width <= 0) return;
      element
        .querySelectorAll('table')
        .forEach((table) => arrangeTable(table, width));
    };
    arrange();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(arrange);
    observer.observe(element);
    return () => observer.disconnect();
  });

  return (
    <div
      ref={ref}
      className={`readable-tables w-full min-w-0 max-w-full overflow-x-auto ${className}`}
    >
      {children}
    </div>
  );
}
