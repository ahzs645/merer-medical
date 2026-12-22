/** @jest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import MaintenanceAlert from './MaintenanceAlert';

let mockCount = 0;
jest.mock('./useReminders', () => ({
  useMaintenanceActionCount: () => mockCount,
}));

const show = (hasNotifications: boolean) =>
  render(
    <MemoryRouter>
      <MaintenanceAlert
        hasNotifications={hasNotifications}
        onOpen={jest.fn()}
      />
    </MemoryRouter>,
  );

describe('MaintenanceAlert', () => {
  it('does not say all caught up while care is due', () => {
    mockCount = 3;
    show(false);
    expect(
      screen.getByText('3 vaccines or check-ups may be due').closest('a'),
    ).toHaveProperty('pathname', '/utilities/health-maintenance');
    expect(screen.queryByText("You're all caught up.")).toBeNull();
  });

  it('says so only when there is nothing else in Alerts', () => {
    mockCount = 0;
    const { unmount } = show(false);
    expect(screen.getByText("You're all caught up.")).toBeTruthy();
    unmount();
    show(true);
    expect(screen.queryByText("You're all caught up.")).toBeNull();
  });
});
