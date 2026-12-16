import { test, expect } from '@fixtures/index';
import type { ShipmentInfo } from '@models/shipment';

test.describe('Manage drafts', { tag: ['@shipments'] }, () => {
  // Test data – the draft every test here starts from (created through the API).
  const draft: ShipmentInfo = {
    receiver: {
      fullName: 'Layla Al-Dosari',
      phone: '0509876543',
      country: 'Saudi Arabia',
      city: 'Dammam',
      postalCode: '32241',
      street: 'Prince Mohammed Street',
    },
    package: { weight: 2, length: 30, width: 20, height: 10 },
    service: 'domestic_standard',
    pickupMethod: 'home',
  };

  test('DRAFT-001 Edit a draft, save it, then finalize it from the list', { tag: '@smoke' }, async ({
    page,
    loggedInUser,
    shipmentsApi,
    homePage,
    shipmentsPage,
  }) => {
    const newCity = 'Khobar';

    await test.step('Setup: create a draft through the API', async () => {
      await shipmentsApi.createDraft(loggedInUser, draft);
    });

    await test.step('Open the draft for editing from My Shipments', async () => {
      await shipmentsPage.goto();
      await shipmentsPage.rowFor(draft.receiver.fullName).edit();
      await expect(homePage.title).toHaveText('Edit Shipment');
      // The form loads the saved draft: wait for its data before changing it.
      await expect(homePage.form.receiverCityInput).toHaveValue(draft.receiver.city);
    });

    await test.step('Change the receiver city and save the draft', async () => {
      await homePage.form.receiverCityInput.fill(newCity);
      await homePage.form.saveDraft();
      await expect(page).toHaveURL('/shipments?success=true');
    });

    const row = shipmentsPage.rowFor(draft.receiver.fullName);

    await test.step('The draft shows the new city', async () => {
      await expect(row.status).toHaveText('Draft');
      await expect(row.destination).toHaveText(`${newCity}, ${draft.receiver.country}`);
    });

    await test.step('Finalize it from the row actions menu', async () => {
      await row.finalize();
    });

    await test.step('It is Finalized and has a tracking number', async () => {
      await expect(row.status).toHaveText('Finalized');
      await expect(row.trackingNumber).toHaveText(/^TR\d+$/);
      await expect(shipmentsPage.draftCount).toHaveText('0');
      await expect(shipmentsPage.finalizedCount).toHaveText('1');
    });
  });

  test('DRAFT-002 Delete a draft from the list', async ({ loggedInUser, shipmentsApi, shipmentsPage }) => {
    await test.step('Setup: create a draft through the API', async () => {
      await shipmentsApi.createDraft(loggedInUser, draft);
    });

    await test.step('Open My Shipments; the draft is listed', async () => {
      await shipmentsPage.goto();
      await expect(shipmentsPage.rowFor(draft.receiver.fullName).root).toBeVisible();
    });

    await test.step('Delete it and confirm', async () => {
      await shipmentsPage.rowFor(draft.receiver.fullName).delete();
      await expect(shipmentsPage.deleteModal.dialog).toBeVisible();
      await shipmentsPage.deleteModal.confirm();
    });

    await test.step('The draft is gone and the list is empty', async () => {
      await expect(shipmentsPage.deleteModal.dialog).toBeHidden();
      await expect(shipmentsPage.emptyState).toBeVisible();
      await expect(shipmentsPage.totalCount).toHaveText('0');
    });
  });
});
