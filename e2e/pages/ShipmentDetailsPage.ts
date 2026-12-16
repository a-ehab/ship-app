import { type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** Shipment details page ("/shipments/<id>"). */
export class ShipmentDetailsPage extends BasePage {
  // ---- Header ----
  /** "← Back to Shipments" link at the top. */
  readonly backLink: Locator;
  /** Heading: the tracking number, or "Draft Shipment #<id>" for drafts. */
  readonly title: Locator;
  /** Status badge next to the buttons: "Draft" or "Finalized". */
  readonly status: Locator;
  /** "Edit" button (drafts only). */
  readonly editLink: Locator;
  /** "Finalize Shipment" button (drafts only). */
  readonly finalizeButton: Locator;
  /** "Repeat" button (finalized only). */
  readonly repeatLink: Locator;
  /** Red "Delete" button. Deletes straight away, without a confirmation dialog. */
  readonly deleteButton: Locator;
  /** Red error message, shown when finalizing or deleting fails. */
  readonly errorAlert: Locator;

  // ---- Sender Information ----
  /** Sender name. */
  readonly senderName: Locator;
  /** Sender phone. */
  readonly senderPhone: Locator;
  /** Sender address: "<street>, <city>, <country> <postal code>". */
  readonly senderAddress: Locator;

  // ---- Receiver Information ----
  /** Receiver name. */
  readonly receiverName: Locator;
  /** Receiver phone. */
  readonly receiverPhone: Locator;
  /** Receiver address: "<street>, <city>, <country> <postal code>". */
  readonly receiverAddress: Locator;

  // ---- Package Details ----
  /** Shipment type: Domestic, Intra-Gulf or International. */
  readonly shipmentType: Locator;
  /** Weight, e.g. "2 kg". */
  readonly weight: Locator;
  /** Dimensions, e.g. "30 × 20 × 10 cm". */
  readonly dimensions: Locator;

  // ---- Service & Options ----
  /** Service id, e.g. "domestic_standard". */
  readonly serviceType: Locator;
  /** Pickup method: "Home Pickup" or "Drop Off at Postal Office". */
  readonly pickupMethod: Locator;
  /** Additional options list, or "No additional options selected". */
  readonly additionalOptions: Locator;

  // ---- Cost Details ----
  /** "Base Shipping Cost" amount. */
  readonly baseCost: Locator;
  /** "Total Cost" amount, e.g. "$24.00". */
  readonly totalCost: Locator;

  constructor(page: Page) {
    super(page);
    this.backLink = page.getByTestId('details-back-link');
    this.title = page.getByTestId('details-title');
    this.status = page.getByTestId('details-status');
    this.editLink = page.getByTestId('details-edit-link');
    this.finalizeButton = page.getByTestId('details-finalize-button');
    this.repeatLink = page.getByTestId('details-repeat-link');
    this.deleteButton = page.getByTestId('details-delete-button');
    this.errorAlert = page.getByTestId('details-error-alert');

    this.senderName = page.getByTestId('details-sender-name');
    this.senderPhone = page.getByTestId('details-sender-phone');
    this.senderAddress = page.getByTestId('details-sender-address');

    this.receiverName = page.getByTestId('details-receiver-name');
    this.receiverPhone = page.getByTestId('details-receiver-phone');
    this.receiverAddress = page.getByTestId('details-receiver-address');

    this.shipmentType = page.getByTestId('details-shipment-type');
    this.weight = page.getByTestId('details-weight');
    this.dimensions = page.getByTestId('details-dimensions');

    this.serviceType = page.getByTestId('details-service-type');
    this.pickupMethod = page.getByTestId('details-pickup-method');
    this.additionalOptions = page.getByTestId('details-additional-options');

    this.baseCost = page.getByTestId('details-base-cost');
    this.totalCost = page.getByTestId('details-total-cost');
  }

  async goto(shipmentId: number): Promise<void> {
    await this.open(`/shipments/${shipmentId}`);
  }

  async finalize(): Promise<void> {
    await this.finalizeButton.click();
  }

  async delete(): Promise<void> {
    await this.deleteButton.click();
  }
}
