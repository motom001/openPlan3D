import { expect, test } from '@playwright/test';

// Every setting says in one line what it changes; what the plan shows of the dimensions sits
// with the other display settings (#133).
test('settings explain themselves, dimension display sits under Appearance', async ({ page }) => {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await settings.getByRole('button', { name: 'Dimensions', exact: true }).click();
  await expect(settings).toContainText('The plan itself does not change.');
  await expect(settings).toContainText('as you measure with a tape inside a room');
  await expect(settings.getByRole('checkbox', { name: 'External Dimensions', exact: true })).toHaveCount(0);

  await settings.getByRole('button', { name: 'Appearance', exact: true }).click();
  await expect(settings.getByText('Dimensions on the plan', { exact: true })).toBeVisible();
  for (const [name, help] of [
    ['Dimensions', 'Lengths along the walls.'],
    ['External Dimensions', 'Overall lengths around the outside of the building.'],
    ['Internal Dimensions', 'Width and depth of each room, drawn inside it.'],
    ['Extension Lines', 'Short marks at both ends of a dimension line.'],
    ['Object Distance', 'How far a selected piece of furniture is from the walls.'],
  ]) {
    await expect(settings.getByRole('checkbox', { name, exact: true })).toHaveAccessibleDescription(help);
  }
  await expect(settings).toContainText('Useful if you know it the other way round');
  await expect(settings).toContainText('Useful to compare floors at the same spot');
});
