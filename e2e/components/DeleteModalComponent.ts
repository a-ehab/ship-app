import { type Locator, type Page } from '@playwright/test';

/** "Delete Shipment" confirmation dialog, opened from a row's actions menu on My Shipments. */
export class DeleteModalComponent {
  /** The whole confirmation dialog. */
  readonly dialog: Locator;
  /** Red "Delete" button: confirms and deletes the shipment. */
  readonly confirmButton: Locator;
  /** "Cancel" button: closes the dialog and keeps the shipment. */
  readonly cancelButton: Locator;

  constructor(page: Page) {
    this.dialog = page.getByTestId('delete-modal');
    this.confirmButton = page.getByTestId('delete-modal-confirm-button');
    this.cancelButton = page.getByTestId('delete-modal-cancel-button');
  }

  async confirm(): Promise<void> {
    await this.confirmButton.click();
  }

  async cancel(): Promise<void> {
    await this.cancelButton.click();
  }
}
