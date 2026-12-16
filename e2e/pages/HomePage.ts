import { type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { SidebarComponent } from '@components/SidebarComponent';
import { ShipmentFormComponent } from '@components/ShipmentFormComponent';

/**
 * Home page ("/"): "Create a New Shipment". The same page shows
 * "Edit Shipment" for /?edit=<id> and "Repeat Shipment" for /?repeat=<id>.
 */
export class HomePage extends BasePage {
  /** Page heading: "Create a New Shipment", "Edit Shipment" or "Repeat Shipment". */
  readonly title: Locator;
  /** Left sidebar (user name, email, log out). */
  readonly sidebar: SidebarComponent;
  /** The shipment form with all its cards and buttons. */
  readonly form: ShipmentFormComponent;

  constructor(page: Page) {
    super(page);
    this.title = page.getByTestId('home-page-title');
    this.sidebar = new SidebarComponent(page);
    this.form = new ShipmentFormComponent(page);
  }

  async goto(): Promise<void> {
    await this.open('/');
  }

  /** Opens the form in edit mode for a draft. */
  async gotoEdit(shipmentId: number): Promise<void> {
    await this.open(`/?edit=${shipmentId}`);
  }
}
