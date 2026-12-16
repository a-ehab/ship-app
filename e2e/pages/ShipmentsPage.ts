import { type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { SidebarComponent } from '@components/SidebarComponent';
import { ShipmentRowComponent } from '@components/ShipmentRowComponent';
import { DeleteModalComponent } from '@components/DeleteModalComponent';

/** My Shipments page ("/shipments"): stats, filters and the shipments table. */
export class ShipmentsPage extends BasePage {
  /** Page heading "My Shipments". */
  readonly title: Locator;
  /** "+ Create Shipment" button at the top right. */
  readonly createShipmentLink: Locator;
  /** Green "Shipment saved successfully!" message, shown after saving or finalizing a shipment. */
  readonly successMessage: Locator;
  /** Red error message, shown when finalizing or deleting from the list fails. */
  readonly errorAlert: Locator;

  /** Number in the "Total Shipments" stats card. */
  readonly totalCount: Locator;
  /** Number in the "Draft" stats card. */
  readonly draftCount: Locator;
  /** Number in the "Finalized" stats card. */
  readonly finalizedCount: Locator;

  /** "Status" filter dropdown: All Statuses / Draft / Finalized. */
  readonly statusFilter: Locator;
  /** "Type" filter dropdown: All Types / Domestic / Intra-Gulf / International. */
  readonly typeFilter: Locator;

  /** The shipments table (hidden when the user has no shipments). */
  readonly table: Locator;
  /** Every row of the table. Use rowFor() to pick one. */
  readonly rows: Locator;
  /** "No shipments found" block, shown instead of the table when the list is empty. */
  readonly emptyState: Locator;

  /** Left sidebar (user name, email, log out). */
  readonly sidebar: SidebarComponent;
  /** "Delete Shipment" confirmation dialog. */
  readonly deleteModal: DeleteModalComponent;

  constructor(page: Page) {
    super(page);
    this.title = page.getByTestId('shipments-page-title');
    this.createShipmentLink = page.getByTestId('create-shipment-link');
    this.successMessage = page.getByTestId('shipments-success-message');
    this.errorAlert = page.getByTestId('shipments-error-alert');

    this.totalCount = page.getByTestId('stats-total-value');
    this.draftCount = page.getByTestId('stats-draft-value');
    this.finalizedCount = page.getByTestId('stats-finalized-value');

    this.statusFilter = page.getByTestId('status-filter-select');
    this.typeFilter = page.getByTestId('type-filter-select');

    this.table = page.getByTestId('shipments-table');
    this.rows = page.getByTestId('shipment-row');
    this.emptyState = page.getByTestId('shipments-empty-state');

    this.sidebar = new SidebarComponent(page);
    this.deleteModal = new DeleteModalComponent(page);
  }

  async goto(): Promise<void> {
    await this.open('/shipments');
  }

  /**
   * The row whose Receiver cell shows this name. Tests give each shipment a
   * receiver name, so this finds "my" row without relying on row order.
   */
  rowFor(receiverName: string): ShipmentRowComponent {
    const row = this.rows.filter({
      has: this.page.getByTestId('shipment-row-receiver').filter({ hasText: receiverName }),
    });
    return new ShipmentRowComponent(row);
  }
}
