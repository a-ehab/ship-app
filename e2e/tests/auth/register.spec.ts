import { test, expect } from '@fixtures/index';
import { uniqueEmail } from '@test-data/factories';

test.describe('Register', { tag: ['@auth', '@smoke'] }, () => {
  test('REG-001 Register a new user with valid data', async ({ page, registerPage, homePage }) => {
    // Test data – a unique email every run keeps the test atomic and repeatable.
    const account = {
      email: uniqueEmail('qa-register'),
      password: 'Test@1234',
      confirmPassword: 'Test@1234',
    };
    const personal = {
      fullName: 'Khalid Al-Otaibi',
      phone: '0551234567',
      country: 'Saudi Arabia',
      city: 'Riyadh',
      postalCode: '12211',
      street: 'King Fahd Road',
    };

    await test.step('Open the Sign Up page', async () => {
      await registerPage.goto();
      await expect(registerPage.title).toHaveText('Create a New Account');
    });

    await test.step('Fill in the form and sign up', async () => {
      await registerPage.fillAccountInfo(account);
      await registerPage.fillPersonalInfo(personal);
      await registerPage.submit();
    });

    await test.step('The new user lands on the home page, logged in', async () => {
      await expect(page).toHaveURL('/');
      await expect(homePage.title).toHaveText('Create a New Shipment');
      await expect(homePage.sidebar.userName).toHaveText(personal.fullName);
      await expect(homePage.sidebar.userEmail).toHaveText(account.email);
    });
  });
});
