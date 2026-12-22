import { expect, test } from '@playwright/test';

// The rest of the suite blocks service workers; here they are the subject.
test.use({ serviceWorkers: 'allow' });

test('Pages open from a link and reload without a connection', async ({
  context,
  page,
}) => {
  await page.goto('/demo/records/medications');
  await page.waitForFunction(() => navigator.serviceWorker?.controller);

  await context.setOffline(true);
  const title = (name: string) =>
    page.getByRole('heading', { level: 1, name, exact: true });

  // Neither address has been opened with the worker in place.
  await page.goto('/demo/records/allergies');
  await expect(title('Allergies')).toBeVisible();
  await page.goto('/demo/records/medications?query=vitamin');
  await expect(title('Medications')).toBeVisible();
  await page.reload();
  await expect(title('Medications')).toBeVisible();
  await expect(page).toHaveURL(/\/demo\/records\/medications\?query=vitamin$/);
  // Comes from the stored list as well.
  await expect(
    page.getByRole('region', { name: 'Allergies and safety checks' }),
  ).toContainText('No allergy match found');
});
