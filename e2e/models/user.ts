/**
 * Shapes of user data. These are TypeScript "types" only: they describe what a
 * user looks like, but hold no values. The values live in the tests or in
 * test-data/factories.ts.
 */

/** Account part of the Sign Up form. */
export interface AccountInfo {
  email: string;
  password: string;
  confirmPassword: string;
}

/** Personal part of the Sign Up form. It becomes the sender on every shipment. */
export interface PersonalInfo {
  fullName: string;
  phone: string;
  /** Country name exactly as shown in the dropdown, e.g. "Saudi Arabia". */
  country: string;
  city: string;
  postalCode: string;
  street: string;
}

/** A complete user, as sent to POST /api/auth/register. */
export interface User extends PersonalInfo {
  email: string;
  password: string;
}
