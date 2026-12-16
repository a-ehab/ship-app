import { test as base, expect } from '@playwright/test';
import { AuthApi } from '@api/AuthApi';
import { ShipmentsApi } from '@api/ShipmentsApi';
import { PromoModalComponent } from '@components/PromoModalComponent';
import { HomePage } from '@pages/HomePage';
import { LoginPage } from '@pages/LoginPage';
import { RegisterPage } from '@pages/RegisterPage';
import { ShipmentDetailsPage } from '@pages/ShipmentDetailsPage';
import { ShipmentsPage } from '@pages/ShipmentsPage';
import { buildUser } from '@test-data/factories';
import type { User } from '@models/user';

/**
 * Custom fixtures: things a test can ask for by name in its arguments, e.g.
 *   test('...', async ({ loginPage, loggedInUser }) => { ... })
 *
 * Why fixtures instead of `new LoginPage(page)` in every test:
 * - less repeated setup code in each test;
 * - each test gets fresh objects, so tests stay independent;
 * - setup and clean-up live in ONE place.
 */
type Fixtures = {
  // Page objects
  registerPage: RegisterPage;
  loginPage: LoginPage;
  homePage: HomePage;
  shipmentsPage: ShipmentsPage;
  shipmentDetailsPage: ShipmentDetailsPage;

  /** Auth API on its own cookie jar: creating a user here does NOT log the browser in. */
  authApi: AuthApi;
  /** Shipments API that shares the browser's cookies: data is created for the logged-in user. */
  shipmentsApi: ShipmentsApi;

  /**
   * A brand-new user, registered through the API, with the browser already
   * logged in as them. Use it for every test that is not about logging in.
   */
  loggedInUser: User;

  /** Runs for every test automatically (auto: true): closes the random promo pop-up. */
  autoClosePromo: void;
};

export const test = base.extend<Fixtures>({
  registerPage: async ({ page }, use) => use(new RegisterPage(page)),
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  homePage: async ({ page }, use) => use(new HomePage(page)),
  shipmentsPage: async ({ page }, use) => use(new ShipmentsPage(page)),
  shipmentDetailsPage: async ({ page }, use) => use(new ShipmentDetailsPage(page)),

  authApi: async ({ request }, use) => use(new AuthApi(request)),
  shipmentsApi: async ({ page }, use) => use(new ShipmentsApi(page.request)),

  loggedInUser: async ({ page }, use) => {
    const user = buildUser();
    // page.request shares cookies with the browser, so registering here also
    // logs the browser in. Much faster than clicking through the sign-up form.
    await new AuthApi(page.request).register(user);
    await use(user);
  },

  autoClosePromo: [
    async ({ page }, use) => {
      const promo = new PromoModalComponent(page);
      // Whenever the pop-up is visible and about to block an action,
      // Playwright closes it first, then carries on with the action.
      await page.addLocatorHandler(promo.dialog, async () => {
        await promo.close();
      });
      await use();
    },
    { auto: true },
  ],
});

export { expect };
