import { test, expect } from '@fixtures/index';
import { buildUser } from '@test-data/factories';

test.describe('Login', { tag: ['@auth', '@smoke'] }, () => {
  test('LOG-001 Log in with valid credentials', async ({ page, authApi, loginPage, homePage }) => {
    // Test data – the user this test logs in as.
    const user = buildUser({ fullName: 'Sara Al-Harbi' });

    await test.step('Setup: create the user through the API (browser stays logged out)', async () => {
      await authApi.register(user);
    });

    await test.step('Open the Log In page', async () => {
      await loginPage.goto();
      await expect(loginPage.title).toBeVisible();
    });

    await test.step('Log in with the email and password', async () => {
      await loginPage.login(user.email, user.password);
    });

    await test.step('The user lands on the home page, logged in as themselves', async () => {
      await expect(page).toHaveURL('/');
      await expect(homePage.title).toHaveText('Create a New Shipment');
      await expect(homePage.sidebar.userName).toHaveText(user.fullName);
      await expect(homePage.sidebar.userEmail).toHaveText(user.email);
    });
  });
});
