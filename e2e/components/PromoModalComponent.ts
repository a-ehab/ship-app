import { type Locator, type Page } from '@playwright/test';

/**
 * "Special Offer!" pop-up. It appears at RANDOM (about half of the visits) on
 * the My Shipments page, about 1.5 s after it loads, and covers the page.
 *
 * Tests never deal with it directly: fixtures/index.ts registers
 * page.addLocatorHandler(), which closes it automatically whenever it shows up
 * and blocks an action. That is Playwright's built-in answer to random overlays.
 */
export class PromoModalComponent {
  /** The whole pop-up dialog ("Special Offer!"). */
  readonly dialog: Locator;
  /** "Close" button inside the pop-up. */
  readonly closeButton: Locator;

  constructor(page: Page) {
    this.dialog = page.getByTestId('promo-modal');
    this.closeButton = page.getByTestId('promo-modal-close-button');
  }

  async close(): Promise<void> {
    await this.closeButton.click();
  }
}
