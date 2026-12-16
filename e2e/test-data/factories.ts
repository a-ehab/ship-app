import type { User } from '@models/user';

/**
 * Test data factories: small functions that build fresh, valid data.
 *
 * Why: every test must be atomic, so it needs its OWN user with an email no
 * other test (or earlier run) has used. A factory gives each test valid
 * defaults, and the test can override any field it wants to check.
 *
 * Rule of thumb: data a test checks or types should be visible in the test
 * itself. Factories are for background data (e.g. "some logged-in user").
 */

/** A value that is different on every call, even across parallel workers. */
export function uniqueId(): string {
  return `${Date.now()}-${Math.floor(Math.random() * 100_000)}`;
}

/** A unique, valid email address for a new account. */
export function uniqueEmail(prefix = 'qa'): string {
  return `${prefix}-${uniqueId()}@qacart.com`;
}

/** A valid user living in Saudi Arabia. Pass overrides to change any field. */
export function buildUser(overrides: Partial<User> = {}): User {
  return {
    email: uniqueEmail(),
    password: 'Test@1234',
    fullName: 'Sara Al-Harbi',
    phone: '0551234567',
    country: 'Saudi Arabia',
    city: 'Jeddah',
    postalCode: '21442',
    street: 'Tahlia Street',
    ...overrides,
  };
}
