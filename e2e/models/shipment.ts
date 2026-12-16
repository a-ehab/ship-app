/**
 * Shapes of shipment data used by the shipment form and the shipments API.
 * Types only, no values.
 */

/** The Receiver Information card. */
export interface ReceiverInfo {
  fullName: string;
  phone: string;
  /** Country name exactly as shown in the dropdown, e.g. "Saudi Arabia". */
  country: string;
  city: string;
  postalCode: string;
  street: string;
}

/** The Package Information card. Weight in kg, sizes in cm. */
export interface PackageInfo {
  weight: number;
  length: number;
  width: number;
  height: number;
}

/** Service ids from the app's service rules, e.g. "domestic_standard". */
export type ServiceId =
  | 'domestic_standard'
  | 'domestic_express'
  | 'gulf_standard'
  | 'gulf_express'
  | 'international_economy'
  | 'international_standard';

/** Pickup methods offered in the Additional Options card. */
export type PickupMethod = 'home' | 'postal_office';

/** Everything a user chooses when creating a shipment (the sender comes from the account). */
export interface ShipmentInfo {
  receiver: ReceiverInfo;
  package: PackageInfo;
  service: ServiceId;
  pickupMethod: PickupMethod;
}

/** The part of the API's shipment response that tests use. */
export interface CreatedShipment {
  id: number;
  status: 'draft' | 'finalized' | string;
  trackingNumber: string | null;
  rate: { base: number; total: number };
}
