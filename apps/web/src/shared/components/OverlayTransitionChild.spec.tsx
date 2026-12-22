/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

import { FormSheet } from './FormSheet';

function Sheet() {
  const [open, setOpen] = useState(true);
  return (
    <FormSheet
      open={open}
      title="Allergy check"
      onRequestClose={() => setOpen(false)}
    >
      <button>Inside</button>
    </FormSheet>
  );
}

it('goes away even if the browser never reports the end of the animation', async () => {
  // jsdom reports none, which is what a busy phone sometimes does.
  const style = document.createElement('style');
  style.textContent = '* { transition-duration: 200ms; }';
  document.head.appendChild(style);
  try {
    render(<Sheet />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), {
      timeout: 2000,
    });
  } finally {
    style.remove();
  }
});
