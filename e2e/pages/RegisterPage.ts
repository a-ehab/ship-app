import { type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import type { AccountInfo, PersonalInfo } from '@models/user';

/** Sign Up page ("/register"). Locators and actions only: no data, no assertions. */
export class RegisterPage extends BasePage {
  /** Page heading "Create a New Account". */
  readonly title: Locator;
  /** Red error box above the form, e.g. "Email is already registered". Only shown after a failed sign-up. */
  readonly errorAlert: Locator;
  /** "Log in here" link under the form, goes to /login. */
  readonly loginLink: Locator;

  // ---- Account Information section ----
  /** "Email" text field. */
  readonly emailInput: Locator;
  /** "Password" text field. */
  readonly passwordInput: Locator;
  /** "Confirm Password" text field. Must match the password. */
  readonly confirmPasswordInput: Locator;

  // ---- Personal Information section (becomes the sender on every shipment) ----
  /** "Full Name" text field. */
  readonly fullNameInput: Locator;
  /** "Phone Number" text field. */
  readonly phoneInput: Locator;
  /** "Country" dropdown. */
  readonly countrySelect: Locator;
  /** "City" text field. */
  readonly cityInput: Locator;
  /** "Postal Code" text field. */
  readonly postalCodeInput: Locator;
  /** "Street" text field. */
  readonly streetInput: Locator;

  /** "Sign Up" button that submits the form. */
  readonly submitButton: Locator;

  constructor(page: Page) {
    super(page);
    this.title = page.getByTestId('register-title');
    this.errorAlert = page.getByTestId('register-error-alert');
    this.loginLink = page.getByTestId('register-login-link');

    this.emailInput = page.getByTestId('register-email-input');
    this.passwordInput = page.getByTestId('register-password-input');
    this.confirmPasswordInput = page.getByTestId('register-confirm-password-input');

    this.fullNameInput = page.getByTestId('register-full-name-input');
    this.phoneInput = page.getByTestId('register-phone-input');
    this.countrySelect = page.getByTestId('register-country-select');
    this.cityInput = page.getByTestId('register-city-input');
    this.postalCodeInput = page.getByTestId('register-postal-code-input');
    this.streetInput = page.getByTestId('register-street-input');

    this.submitButton = page.getByTestId('register-submit-button');
  }

  async goto(): Promise<void> {
    await this.open('/register');
  }

  async fillAccountInfo(account: AccountInfo): Promise<void> {
    await this.emailInput.fill(account.email);
    await this.passwordInput.fill(account.password);
    await this.confirmPasswordInput.fill(account.confirmPassword);
  }

  async fillPersonalInfo(personal: PersonalInfo): Promise<void> {
    await this.fullNameInput.fill(personal.fullName);
    await this.phoneInput.fill(personal.phone);
    await this.countrySelect.selectOption({ label: personal.country });
    await this.cityInput.fill(personal.city);
    await this.postalCodeInput.fill(personal.postalCode);
    await this.streetInput.fill(personal.street);
  }

  async submit(): Promise<void> {
    await this.submitButton.click();
  }
}
