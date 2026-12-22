/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { TrackerEntrySheet } from './TrackerEntrySheet';
import { TrackerEntry } from './trackerTypes';

jest.mock('../../shared/components/FormSheet', () => ({
  FormSheet: ({ title, children }: any) => (
    <div>
      <h2>{title}</h2>
      {children}
    </div>
  ),
}));

const entry: TrackerEntry = {
  id: 'entry-1',
  kind: 'vital',
  label: 'Weight',
  value: '72',
  unit: 'kg',
  recordedAt: '2026-02-03T10:15:00.000Z',
  note: 'after breakfast',
};
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

describe('TrackerEntrySheet', () => {
  it('opens on the entry being corrected and hands back the change', async () => {
    const onSubmit = jest.fn();
    render(
      <TrackerEntrySheet
        open
        entry={entry}
        onClose={jest.fn()}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByText('Edit tracker entry')).toBeTruthy();
    expect(field('Name').value).toBe('Weight');

    fireEvent.change(field('Value'), { target: { value: '27' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const draft = onSubmit.mock.calls[0][0];
    expect(draft).toMatchObject({ value: '27', unit: 'kg', kind: 'vital' });
    expect(new Date(draft.recordedAt).toISOString()).toBe(entry.recordedAt);
  });

  it('leaves nothing of a cancelled correction in the next new entry', () => {
    const props = { open: true, onClose: jest.fn(), onSubmit: jest.fn() };
    const { rerender } = render(<TrackerEntrySheet {...props} entry={entry} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    rerender(<TrackerEntrySheet {...props} />);
    expect(field('Value').value).toBe('');
    expect(field('Name').value).toBe('');
  });
});
