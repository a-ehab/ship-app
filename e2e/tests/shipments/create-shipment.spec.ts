import { test, expect } from '@fixtures/index';
import type { ShipmentInfo } from '@models/shipment';

test.describe('Create shipment', { tag: ['@shipments', '@smoke'] }, () => {
  // Test data – a domestic shipment (Saudi Arabia → Saudi Arabia).
  // Expected price from the pricing rules: Domestic Standard $15.00
  // + 2 kg × $0.50 + home pickup in Saudi Arabia $8.00 = $24.00.
  const shipment: ShipmentInfo = {
    receiver: {
      fullName: 'Omar Al-Qahtani',
      phone: '0501234567',
      country: 'Saudi Arabia',
      city: 'Riyadh',
      postalCode: '12211',
      street: 'Olaya Street',
    },
    package: { weight: 2, length: 30, width: 20, height: 10 },
    service: 'domestic_standard',
    pickupMethod: 'home',
  };

  test('SHIP-001 Create and finalize a domestic shipment', async ({ page, loggedInUser, homePage, shipmentsPage }) => {
    await test.step('Open the shipment form; the sender is the logged-in user', async () => {
      await homePage.goto();
      await expect(homePage.title).toHaveText('Create a New Shipment');
      await expect(homePage.form.senderSummary).toHaveText(`${loggedInUser.fullName} - ${loggedInUser.country}`);
    });

    await test.step('Fill in the receiver and the package', async () => {
      await homePage.form.fillReceiver(shipment.receiver);
      await homePage.form.fillPackage(shipment.package);
    });

    await test.step('Choose the service and pickup method; the price is calculated', async () => {
      await homePage.form.selectService(shipment.service);
      await homePage.form.selectPickupMethod(shipment.pickupMethod);
      await expect(homePage.form.totalPrice).toHaveText('$24.00');
    });

    await test.step('Finalize the shipment', async () => {
      await homePage.form.finalize();
    });

    await test.step('My Shipments shows it as Finalized with a tracking number', async () => {
      await expect(page).toHaveURL('/shipments?success=true');
      await expect(shipmentsPage.successMessage).toHaveText('Shipment saved successfully!');
      await expect(shipmentsPage.rows).toHaveCount(1);

      const row = shipmentsPage.rowFor(shipment.receiver.fullName);
      await expect(row.status).toHaveText('Finalized');
      await expect(row.trackingNumber).toHaveText(/^TR\d+$/);
      await expect(row.sender).toHaveText(loggedInUser.fullName);
      await expect(row.destination).toHaveText(`${shipment.receiver.city}, ${shipment.receiver.country}`);
      await expect(row.type).toHaveText('Domestic');
      await expect(shipmentsPage.finalizedCount).toHaveText('1');
    });
  });

  test('SHIP-002 Save a new shipment as a draft', async ({ page, loggedInUser, homePage, shipmentsPage }) => {
    await test.step('Open the shipment form', async () => {
      await homePage.goto();
      await expect(homePage.form.senderSummary).toContainText(loggedInUser.fullName);
    });

    await test.step('Fill in the receiver and the package, then Save as Draft', async () => {
      await homePage.form.fillReceiver(shipment.receiver);
      await homePage.form.fillPackage(shipment.package);
      await homePage.form.saveDraft();
    });

    await test.step('My Shipments shows it as a Draft without a tracking number', async () => {
      await expect(page).toHaveURL('/shipments?success=true');
      await expect(shipmentsPage.successMessage).toBeVisible();

      const row = shipmentsPage.rowFor(shipment.receiver.fullName);
      await expect(row.status).toHaveText('Draft');
      await expect(row.trackingNumber).toHaveText('-');
      await expect(shipmentsPage.draftCount).toHaveText('1');
      await expect(shipmentsPage.finalizedCount).toHaveText('0');
    });
  });
});
