import { type APIRequestContext } from '@playwright/test';
import type { User } from '@models/user';
import type { CreatedShipment, ShipmentInfo } from '@models/shipment';

/**
 * Shipments API, used for TEST SETUP only, e.g. "give me a draft so I can test
 * deleting it". Pass `page.request` of a logged-in page, so the shipment
 * belongs to the same user the browser is logged in as.
 */
export class ShipmentsApi {
  constructor(private readonly request: APIRequestContext) {}

  /** POST /api/shipments/draft. Saves a draft (no price is calculated for drafts). */
  async createDraft(sender: User, shipment: ShipmentInfo): Promise<CreatedShipment> {
    return this.send('/api/shipments/draft', sender, shipment);
  }

  /** POST /api/shipments/finalize. Creates a finalized shipment; the server calculates the price. */
  async createFinalized(sender: User, shipment: ShipmentInfo): Promise<CreatedShipment> {
    return this.send('/api/shipments/finalize', sender, shipment);
  }

  private async send(url: string, sender: User, shipment: ShipmentInfo): Promise<CreatedShipment> {
    const response = await this.request.post(url, { data: toPayload(sender, shipment) });
    if (!response.ok()) {
      throw new Error(`POST ${url} failed: ${response.status()} ${await response.text()}`);
    }
    const body = await response.json();
    return body.shipment as CreatedShipment;
  }
}

/** Converts our test models into the nested body the API expects. */
function toPayload(sender: User, shipment: ShipmentInfo) {
  const { receiver, package: pkg } = shipment;
  return {
    from: {
      name: sender.fullName,
      phone: sender.phone,
      country: sender.country,
      city: sender.city,
      street: sender.street,
      postalCode: sender.postalCode,
    },
    to: {
      name: receiver.fullName,
      phone: receiver.phone,
      country: receiver.country,
      city: receiver.city,
      street: receiver.street,
      postalCode: receiver.postalCode,
    },
    package: { ...pkg, description: '' },
    service: { type: shipment.service, pickupMethod: shipment.pickupMethod },
    additional: { signature: false, liquid: false, insurance: false, packaging: false },
  };
}
