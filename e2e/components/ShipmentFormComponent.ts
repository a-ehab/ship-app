import { type Locator, type Page } from '@playwright/test';
import type { PackageInfo, PickupMethod, ReceiverInfo, ServiceId } from '@models/shipment';

/**
 * The shipment form on the home page ("/"), also used for /?edit=<id> and
 * /?repeat=<id>. The cards unlock in order: Sender (filled from the account)
 * → Receiver → Package → Service, Options and Rate.
 *
 * Playwright's fill()/click() wait until a field is enabled, so the methods
 * below need no extra waiting when a card is still locked.
 */
export class ShipmentFormComponent {
  // ---- Sender (read-only) ----
  /** Sender summary line: "<sender name> - <sender country>", taken from the account. */
  readonly senderSummary: Locator;

  // ---- Receiver Information card ----
  /** The whole Receiver Information card. */
  readonly receiverCard: Locator;
  /** Receiver "Full Name" text field. */
  readonly receiverNameInput: Locator;
  /** Receiver "Phone Number" text field. */
  readonly receiverPhoneInput: Locator;
  /** Receiver "Country" dropdown. Its value decides the shipment type (Domestic, IntraGulf, International). */
  readonly receiverCountrySelect: Locator;
  /** Receiver "City" text field. */
  readonly receiverCityInput: Locator;
  /** Receiver "Street Address" text field (optional). */
  readonly receiverStreetInput: Locator;
  /** Receiver "Postal Code" text field. */
  readonly receiverPostalCodeInput: Locator;

  // ---- Package Information card ----
  /** The whole Package Information card. */
  readonly packageCard: Locator;
  /** "Weight (kg)" number field. */
  readonly weightInput: Locator;
  /** "Length (cm)" number field. */
  readonly lengthInput: Locator;
  /** "Width (cm)" number field. */
  readonly widthInput: Locator;
  /** "Height (cm)" number field. */
  readonly heightInput: Locator;

  // ---- Service Selection card ----
  /** The whole Service Selection card (radio buttons, one per service). */
  readonly serviceCard: Locator;

  // ---- Additional Options card ----
  /** The whole Additional Options card (checkboxes + pickup method). */
  readonly additionalOptionsCard: Locator;

  // ---- Rate card ----
  /** "Total Price" value in the Rate card, e.g. "$24.00" ("-" until a service is chosen). */
  readonly totalPrice: Locator;

  // ---- Form buttons and messages ----
  /** "Save as Draft" button under the form. */
  readonly saveDraftButton: Locator;
  /** "Finalize Shipment" button under the form. */
  readonly finalizeButton: Locator;
  /** Red error box at the top of the form, shown when saving fails. */
  readonly errorAlert: Locator;

  constructor(private readonly page: Page) {
    this.senderSummary = page.getByTestId('sender-summary');

    this.receiverCard = page.getByTestId('receiver-card');
    this.receiverNameInput = page.getByTestId('receiverName-input');
    this.receiverPhoneInput = page.getByTestId('receiverPhone-input');
    this.receiverCountrySelect = page.getByTestId('receiverCountry-select');
    this.receiverCityInput = page.getByTestId('receiverCity-input');
    this.receiverStreetInput = page.getByTestId('receiverStreet-input');
    this.receiverPostalCodeInput = page.getByTestId('receiverPostalCode-input');

    this.packageCard = page.getByTestId('package-card');
    this.weightInput = page.getByTestId('weight-input');
    this.lengthInput = page.getByTestId('length-input');
    this.widthInput = page.getByTestId('width-input');
    this.heightInput = page.getByTestId('height-input');

    this.serviceCard = page.getByTestId('service-card');
    this.additionalOptionsCard = page.getByTestId('additional-options-card');
    this.totalPrice = page.getByTestId('rate-total-price');

    this.saveDraftButton = page.getByTestId('save-draft-button');
    this.finalizeButton = page.getByTestId('finalize-shipment-button');
    this.errorAlert = page.getByTestId('shipment-form-error-alert');
  }

  /** Radio button for one service, e.g. serviceRadio('domestic_standard'). */
  serviceRadio(service: ServiceId): Locator {
    return this.page.getByTestId(`service-${service}-radio`);
  }

  /** Radio button for a pickup method: 'home' (Home Pickup) or 'postal_office' (Drop Off). */
  pickupRadio(method: PickupMethod): Locator {
    return this.page.getByTestId(`pickup-${method}-radio`);
  }

  async fillReceiver(receiver: ReceiverInfo): Promise<void> {
    await this.receiverNameInput.fill(receiver.fullName);
    await this.receiverPhoneInput.fill(receiver.phone);
    await this.receiverCountrySelect.selectOption({ label: receiver.country });
    await this.receiverCityInput.fill(receiver.city);
    await this.receiverStreetInput.fill(receiver.street);
    await this.receiverPostalCodeInput.fill(receiver.postalCode);
  }

  async fillPackage(pkg: PackageInfo): Promise<void> {
    await this.weightInput.fill(String(pkg.weight));
    await this.lengthInput.fill(String(pkg.length));
    await this.widthInput.fill(String(pkg.width));
    await this.heightInput.fill(String(pkg.height));
  }

  async selectService(service: ServiceId): Promise<void> {
    await this.serviceRadio(service).check();
  }

  async selectPickupMethod(method: PickupMethod): Promise<void> {
    await this.pickupRadio(method).check();
  }

  async saveDraft(): Promise<void> {
    await this.saveDraftButton.click();
  }

  async finalize(): Promise<void> {
    await this.finalizeButton.click();
  }
}
