import { type APIRequestContext } from '@playwright/test';
import type { User } from '@models/user';

/**
 * Auth API, used for TEST SETUP only (creating data fast, without clicking
 * through the UI). The UI flows themselves are tested in tests/auth/.
 *
 * Which request context you pass decides who ends up logged in:
 * - the `request` fixture has its own cookies, so the browser stays logged OUT;
 * - `page.request` shares cookies with the browser, so the browser is logged IN.
 */
export class AuthApi {
  constructor(private readonly request: APIRequestContext) {}

  /** POST /api/auth/register. Creates the user and sets the auth cookie on this context. */
  async register(user: User): Promise<void> {
    const response = await this.request.post('/api/auth/register', { data: user });
    if (!response.ok()) {
      throw new Error(`Register via API failed: ${response.status()} ${await response.text()}`);
    }
  }
}
