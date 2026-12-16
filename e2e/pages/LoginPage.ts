import { type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** Log In page ("/login"). Locators and actions only: no data, no assertions. */
export class LoginPage extends BasePage {
  /** Page heading "Log In". */
  readonly title: Locator;
  /** Red error box above the form, e.g. "Invalid email or password". Only shown after a failed login. */
  readonly errorAlert: Locator;
  /** "Email" text field. */
  readonly emailInput: Locator;
  /** "Password" text field. */
  readonly passwordInput: Locator;
  /** "Log In" button that submits the form. */
  readonly submitButton: Locator;
  /** "Sign up here" link under the form, goes to /register. */
  readonly registerLink: Locator;

  constructor(page: Page) {
    super(page);
    this.title = page.getByTestId('login-title');
    this.errorAlert = page.getByTestId('login-error-alert');
    this.emailInput = page.getByTestId('login-email-input');
    this.passwordInput = page.getByTestId('login-password-input');
    this.submitButton = page.getByTestId('login-submit-button');
    this.registerLink = page.getByTestId('login-register-link');
  }

  async goto(): Promise<void> {
    await this.open('/login');
  }

  async login(email: string, password: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }
}
