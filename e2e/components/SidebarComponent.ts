import { type Locator, type Page } from '@playwright/test';

/**
 * Left sidebar shown on every page once the user is logged in.
 * A "component" (not a page) because it appears on many pages.
 */
export class SidebarComponent {
  /** Full name of the logged-in user, shown at the bottom of the sidebar. */
  readonly userName: Locator;
  /** Email of the logged-in user, shown under their name. */
  readonly userEmail: Locator;
  /** "Log Out" button at the very bottom of the sidebar. */
  readonly logoutButton: Locator;

  constructor(page: Page) {
    this.userName = page.getByTestId('sidebar-user-name');
    this.userEmail = page.getByTestId('sidebar-user-email');
    this.logoutButton = page.getByTestId('sidebar-logout-button');
  }

  async logout(): Promise<void> {
    await this.logoutButton.click();
  }
}
