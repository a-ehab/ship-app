import { type Locator } from '@playwright/test';

/**
 * ONE row of the My Shipments table. All locators are searched INSIDE the row
 * (root.getByTestId), so "status" means this row's status, not the first one
 * on the page. Get a row from ShipmentsPage.rowFor(...).
 */
export class ShipmentRowComponent {
  /** Tracking number cell ("-" while the shipment is a draft). */
  readonly trackingNumber: Locator;
  /** Sender name cell. */
  readonly sender: Locator;
  /** Receiver name cell. */
  readonly receiver: Locator;
  /** Destination cell: "<receiver city>, <receiver country>". */
  readonly destination: Locator;
  /** Shipment type cell: Domestic, Intra-Gulf or International. */
  readonly type: Locator;
  /** Status badge: "Draft" or "Finalized". */
  readonly status: Locator;
  /** "⋮" button at the start of the row that opens the actions menu. */
  readonly actionsButton: Locator;
  /** The actions menu that drops down from the "⋮" button. */
  readonly actionsMenu: Locator;
  /** Menu item "View": opens the shipment details page. */
  readonly viewAction: Locator;
  /** Menu item "Edit" (drafts only): opens the form with /?edit=<id>. */
  readonly editAction: Locator;
  /** Menu item "Finalize Shipment" (drafts only): finalizes the draft in place. */
  readonly finalizeAction: Locator;
  /** Menu item "Repeat" (finalized only): opens the form pre-filled with /?repeat=<id>. */
  readonly repeatAction: Locator;
  /** Menu item "Delete": opens the Delete Shipment confirmation dialog. */
  readonly deleteAction: Locator;

  constructor(readonly root: Locator) {
    this.trackingNumber = root.getByTestId('shipment-row-tracking-number');
    this.sender = root.getByTestId('shipment-row-sender');
    this.receiver = root.getByTestId('shipment-row-receiver');
    this.destination = root.getByTestId('shipment-row-destination');
    this.type = root.getByTestId('shipment-row-type');
    this.status = root.getByTestId('shipment-row-status');
    this.actionsButton = root.getByTestId('shipment-row-actions-button');
    this.actionsMenu = root.getByTestId('shipment-actions-menu');
    this.viewAction = root.getByTestId('shipment-action-view');
    this.editAction = root.getByTestId('shipment-action-edit');
    this.finalizeAction = root.getByTestId('shipment-action-finalize');
    this.repeatAction = root.getByTestId('shipment-action-repeat');
    this.deleteAction = root.getByTestId('shipment-action-delete');
  }

  async openActions(): Promise<void> {
    await this.actionsButton.click();
  }

  async view(): Promise<void> {
    await this.openActions();
    await this.viewAction.click();
  }

  async edit(): Promise<void> {
    await this.openActions();
    await this.editAction.click();
  }

  async finalize(): Promise<void> {
    await this.openActions();
    await this.finalizeAction.click();
  }

  async delete(): Promise<void> {
    await this.openActions();
    await this.deleteAction.click();
  }
}
