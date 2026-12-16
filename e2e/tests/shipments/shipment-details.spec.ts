import { test, expect } from '@fixtures/index';
import type { ShipmentInfo } from '@models/shipment';

test.describe('Shipment details', { tag: ['@shipments', '@smoke'] }, () => {
  test('DETAILS-001 View a finalized shipment from the list', async ({
    page,
    loggedInUser,
    shipmentsApi,
    shipmentsPage,
    shipmentDetailsPage,
  }) => {
    // Test data – a finalized domestic shipment (created through the API).
    const shipment: ShipmentInfo = {
      receiver: {
        fullName: 'Noura Al-Shehri',
        phone: '0507654321',
        country: 'Saudi Arabia',
        city: 'Mecca',
        postalCode: '24231',
        street: 'Ibrahim Al-Khalil Road',
      },
      package: { weight: 2, length: 30, width: 20, height: 10 },
      service: 'domestic_standard',
      pickupMethod: 'home',
    };

    const created = await test.step('Setup: create a finalized shipment through the API', async () => {
      return shipmentsApi.createFinalized(loggedInUser, shipment);
    });

    await test.step('Open it with View from the row actions menu', async () => {
      await shipmentsPage.goto();
      await shipmentsPage.rowFor(shipment.receiver.fullName).view();
      await expect(page).toHaveURL(`/shipments/${created.id}`);
    });

    await test.step('The header shows the tracking number and Finalized status', async () => {
      await expect(shipmentDetailsPage.title).toHaveText(created.trackingNumber!);
      await expect(shipmentDetailsPage.status).toHaveText('Finalized');
    });

    await test.step('Sender and receiver details are correct', async () => {
      const { receiver } = shipment;
      await expect(shipmentDetailsPage.senderName).toHaveText(loggedInUser.fullName);
      await expect(shipmentDetailsPage.receiverName).toHaveText(receiver.fullName);
      await expect(shipmentDetailsPage.receiverPhone).toHaveText(receiver.phone);
      await expect(shipmentDetailsPage.receiverAddress).toHaveText(
        `${receiver.street}, ${receiver.city}, ${receiver.country} ${receiver.postalCode}`,
      );
    });

    await test.step('Package, service and cost are correct', async () => {
      await expect(shipmentDetailsPage.shipmentType).toHaveText('Domestic');
      await expect(shipmentDetailsPage.weight).toHaveText('2 kg');
      await expect(shipmentDetailsPage.dimensions).toHaveText('30 × 20 × 10 cm');
      await expect(shipmentDetailsPage.serviceType).toHaveText('domestic_standard');
      await expect(shipmentDetailsPage.pickupMethod).toHaveText('Home Pickup');
      await expect(shipmentDetailsPage.additionalOptions).toHaveText('No additional options selected');
      // $15.00 base + 2 kg × $0.50 + $8.00 home pickup (Saudi Arabia).
      await expect(shipmentDetailsPage.totalCost).toHaveText('$24.00');
    });
  });
});
