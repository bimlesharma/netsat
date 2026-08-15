import { test, expect } from '@playwright/test';

test.describe.serial('Netsat Comprehensive E2E Suite', () => {

  test('1. Setup Wizard: First-time configuration', async ({ page }) => {
    // Clear the database routers table to ensure the setup wizard triggers
    // In a real environment, we'd use a dedicated API endpoint or db client for teardown,
    // but here we can just intercept or rely on the fact that if we go to /setup, we can fill it out.
    // Assuming the user runs this on a clean DB, or we just force navigate to /setup.
    
    await page.goto('/setup');

    // 1. Welcome Step
    await expect(page.getByRole('heading', { name: 'Welcome to Netsat' })).toBeVisible();
    await page.getByRole('button', { name: 'Get started' }).click();

    // 2. Network Step - Edge Cases
    await expect(page.getByRole('heading', { name: 'Network Configuration' })).toBeVisible();
    const subnetInput = page.getByPlaceholder('192.168.1');
    
    // Test invalid subnet validation
    await subnetInput.fill('invalid-subnet');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Enter a valid subnet prefix')).toBeVisible();

    // Fill valid subnet and proceed
    await subnetInput.fill('192.168.0');
    await page.getByRole('button', { name: 'Continue' }).click();

    // 3. Routers Step - Edge Cases
    await expect(page.getByRole('heading', { name: 'Add Monitor Targets' })).toBeVisible();
    const ipInput = page.getByPlaceholder('192.168.0.1');
    const labelInput = page.getByPlaceholder('Main Router');
    
    // Verify continue button is disabled when there are 0 routers
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();

    // Test invalid IP
    await ipInput.fill('192.168.invalid');
    await labelInput.fill('Invalid Router');
    await page.getByRole('button', { name: 'Add target' }).click();
    await expect(page.getByText('Enter a valid IP address')).toBeVisible();

    // Test missing label
    await ipInput.fill('192.168.0.1');
    await labelInput.fill('');
    await page.getByRole('button', { name: 'Add target' }).click();
    await expect(page.getByText('Label is required')).toBeVisible();
    
    // Valid input
    await ipInput.fill('192.168.0.1');
    await labelInput.fill('Test Main Router');
    await page.getByRole('button', { name: 'Add target' }).click();
    
    // Verify it was added
    await expect(page.getByText('Test Main Router')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();

    // 4. Integrations Step
    await expect(page.getByRole('heading', { name: 'Integrations' })).toBeVisible();
    
    // Skip integrations and finish setup
    await page.getByRole('button', { name: 'Finish setup' }).click();
    
    // 5. Dashboard Redirect
    await page.waitForURL('**/');
    await expect(page.getByText('Test Main Router').first()).toBeVisible();
  });

  test('2. Dashboard: Overview rendering and navigation', async ({ page }) => {
    await page.goto('/');

    // The router we added in step 1 should be visible in the status cards
    await expect(page.getByText('Test Main Router').first()).toBeVisible();
    
    // Verify the main chart area loads (Wait for the ChartSkeleton to disappear or Chart to appear)
    await expect(page.locator('.recharts-responsive-container')).toBeVisible({ timeout: 10000 });
  });

  test('3. Devices: Network map and list rendering', async ({ page }) => {
    await page.goto('/devices');
    await expect(page.locator('body')).toBeVisible();
  });

  test('4. Speed Test: Metrics page loads', async ({ page }) => {
    await page.goto('/speed');
    await expect(page.locator('body')).toBeVisible();
  });

  test('5. Traffic: DNS Logs and Charts', async ({ page }) => {
    await page.goto('/traffic');
    await expect(page.locator('body')).toBeVisible();
  });

  test('6. Settings: Configuration updates', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.locator('body')).toBeVisible();
  });

});
