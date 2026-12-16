import { type Page } from '@playwright/test';

/**
 * Parent class of every page object. Holds what all pages share.
 */
export abstract class BasePage {
  constructor(readonly page: Page) {}

  /**
   * Opens a path and waits until the app has hydrated.
   *
   * Why: the server sends the HTML first, then Svelte "hydrates" it (attaches
   * click/submit handlers). A click that lands before that is lost, e.g. a form
   * submits as a plain GET. The app's root layout sets <html data-hydrated="true">
   * once it is ready, and we wait for that — a condition, not a fixed sleep.
   */
  protected async open(path: string): Promise<void> {
    await this.page.goto(path);
    await this.page.waitForFunction(() => document.documentElement.dataset.hydrated === 'true');
  }
}
