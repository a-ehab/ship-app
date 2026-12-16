import { test, expect } from '@fixtures/index';

test.describe('Logout', { tag: ['@auth', '@smoke'] }, () => {
  test('LOGOUT-001 Log out from the sidebar', async ({ page, loggedInUser, homePage, loginPage }) => {
    await test.step('Open the home page as a logged-in user', async () => {
      await homePage.goto();
      await expect(homePage.sidebar.userEmail).toHaveText(loggedInUser.email);
    });

    await test.step('Click Log Out in the sidebar', async () => {
      await homePage.sidebar.logout();
    });

    await test.step('The user is on the Log In page', async () => {
      await expect(page).toHaveURL('/login');
      await expect(loginPage.title).toBeVisible();
    });

    await test.step('The session is gone: opening a private page sends the user back to Log In', async () => {
      await homePage.goto();
      await expect(page).toHaveURL(/\/login/);
    });
  });
});
