# Backend & API Reference (2)

The reference for ShipTest's HTTP API and database: every endpoint with its request, response and error cases, every table with its columns, and the operations that write to each table.

Business rules (why a shipment is allowed, how pricing is defined) live in the user stories: [`stories/`](../stories/README.md), also grouped by domain in [`knowledge-base-2/`](../knowledge-base-2/README.md). This document describes how the backend implements them. When the two disagree, the code is what runs. Fix whichever one is wrong.

> Written against the code on `main`. `npm run ingest` indexes only `stories/*.md` (top level, README excluded) and `src/lib/rules/*.json` for the customer-facing AI assistant. Neither this file nor `knowledge-base-2/` is indexed, so internal schema and endpoint details stay out of its answers.

---

## Contents

1. [Architecture](#1-architecture)
2. [Conventions](#2-conventions)
3. [Authentication](#3-authentication)
4. [Shared data shapes](#4-shared-data-shapes)
5. [Endpoints](#5-endpoints)
   - [Auth](#51-auth)
   - [Form rules](#52-form-rules)
   - [Rates](#53-rates)
   - [Shipments](#54-shipments)
   - [AI assistant & agent](#55-ai-assistant--agent)
6. [Validation reference](#6-validation-reference)
7. [Pricing reference](#7-pricing-reference)
8. [Database](#8-database)
9. [When each table is written](#9-when-each-table-is-written)
10. [Known gaps](#10-known-gaps)

---

## 1. Architecture

| Layer | Location | Role |
|-------|----------|------|
| HTTP routes | `src/routes/api/**/+server.ts` | Parse the request, call validators/services/repositories, shape the JSON response |
| Auth hook | `src/hooks.server.ts`, `src/lib/server/auth.ts` | Resolves the user from the `auth_session` cookie on every request into `locals.user` |
| Guard | `src/lib/server/guard.ts` | `requireUser(event)`: returns the user or throws 401 |
| Payload mapper | `src/lib/server/shipment-payload.ts` | Converts the nested API shipment payload to flat `ShipmentFormData` |
| Validators | `src/lib/server/validators/shipment-validator.ts` | All shipment business-rule enforcement |
| Rate calculator | `src/lib/server/services/rate-calculator.ts` | Server-side pricing, the single source of truth for prices |
| Repositories | `src/lib/server/repositories/*.ts` | The only code that touches `User` and `Shipment` through Prisma |
| Rules config | `src/lib/rules/*.json` | Countries, services, pricing, card field definitions |
| AI | `src/lib/server/ai/*.ts` | Agent (tool-calling), RAG Q&A, retriever, OpenRouter client |
| Database | `prisma/schema.prisma` | SQLite via Prisma |

Stack: SvelteKit (adapter-node), Prisma 5 + SQLite, bcrypt, jsonwebtoken, LangChain + OpenRouter.

Page routes (`/shipments`, `/shipments/[id]`) load data on the server directly through the repositories, not through the API. See [§9](#9-when-each-table-is-written).

---

## 2. Conventions

- **Base URL:** `http://localhost:5173` in `npm run dev`, `http://localhost:3000` for `npm start`.
- **Content type:** request and response bodies are JSON. Send `Content-Type: application/json`.
- **Dates** are serialized as ISO-8601 strings (`"2026-12-08T10:15:30.000Z"`).
- **Money** is USD, rounded to 2 decimals by the rate calculator. **Weight** is kg. **Dimensions** are cm.
- **Country values** are English names exactly as in `src/lib/rules/countries.json`: `Saudi Arabia`, `United Arab Emirates`, `Kuwait`, `Bahrain`, `Qatar`, `Oman` (Gulf), and `Egypt`, `Jordan`, `Lebanon`, `Iraq` (non-Gulf). Matching is case-sensitive.

### Error format

Route handlers return errors as:

```json
{ "error": "Human-readable message" }
```

Some add more fields:

| Field | Present on | Meaning |
|-------|-----------|---------|
| `details` | shipment create/update/finalize failures | Underlying exception or calculator message |
| `validationErrors` | draft save, finalize | Map of `fieldName → message` (see [§6](#6-validation-reference)) |
| `message` | finalize-by-id validation failure | Extra explanation |

**Exception:** a 401 raised by `requireUser()` comes from SvelteKit's `error()` helper, so its body is `{ "message": "Unauthorized" }` (key `message`, not `error`). `GET /api/auth/me` and the login endpoint return `{ "error": ... }` instead.

A malformed JSON body throws inside the handler's `try` and is reported as that handler's generic failure (usually 500, but 400 on the shipment create/update/finalize routes).

### Status codes used

| Code | Meaning in this API |
|------|---------------------|
| 200 | OK |
| 201 | Created (register, shipment create, draft, finalize-new) |
| 400 | Missing/invalid input, business-rule violation, editing a finalized shipment |
| 401 | Not signed in, or bad credentials |
| 404 | Shipment not found **or belongs to another user**, unknown service id |
| 409 | Email already registered |
| 500 | Unexpected failure |
| 503 | AI endpoint called with no `OPENROUTER_API_KEY` |

---

## 3. Authentication

Session is a **JWT in an HTTP-only cookie**.

| Property | Value |
|----------|-------|
| Cookie name | `auth_session` |
| Contents | JWT `{ userId, email, iat, exp }` signed with `JWT_SECRET` (HS256) |
| Lifetime | 30 days (JWT `exp` and cookie `Max-Age`) |
| Flags | `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` only when `NODE_ENV=production` |
| Set by | `POST /api/auth/register`, `POST /api/auth/login` |
| Cleared by | `POST /api/auth/logout` |

On every request `hooks.server.ts` verifies the token and loads the user (without password) from the DB. A missing, expired or tampered token gives `locals.user = null`. No error is raised at that point.

If `JWT_SECRET` is unset, the server falls back to a hard-coded secret. Always set it outside local development.

**Endpoint protection:**

| Requires sign-in | Public |
|------------------|--------|
| `/api/auth/me`, `/api/shipments/**`, `/api/agent/chat`, `/api/assistant/**` | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/rules/**`, `/api/rates`, `/api/agent/health` |

Shipment endpoints are additionally **owner-scoped**: every lookup is `WHERE id = ? AND userId = ?`, so another user's shipment returns 404 (not 403).

For API testing, log in once and reuse the cookie:

```bash
curl -c cookies.txt -H "Content-Type: application/json" \
  -d '{"email":"ksa@qacart.com","password":"Test@1234"}' \
  http://localhost:5173/api/auth/login

curl -b cookies.txt http://localhost:5173/api/shipments
```

Seeded accounts (all with password `Test@1234`): `jor@qacart.com`, `ksa@qacart.com`, `uae@qacart.com`, `kwt@qacart.com`, `egy@qacart.com`.

---

## 4. Shared data shapes

### 4.1 User (response)

Password is never returned.

```json
{
  "id": 2,
  "email": "ksa@qacart.com",
  "fullName": "Khalid Al-Otaibi",
  "phone": "0551234567",
  "country": "Saudi Arabia",
  "city": "Riyadh",
  "street": "King Fahd Road",
  "postalCode": "12211",
  "createdAt": "2026-12-01T09:00:00.000Z",
  "updatedAt": "2026-12-01T09:00:00.000Z"
}
```

### 4.2 Shipment payload (request, nested)

Used by `POST /api/shipments/draft`, `POST /api/shipments/finalize` and `PUT /api/shipments/:id`. Converted to flat form data by `toShipmentFormData()`.

```json
{
  "from": {
    "name": "Khalid Al-Otaibi", "phone": "0551234567", "country": "Saudi Arabia",
    "city": "Riyadh", "street": "King Fahd Road", "postalCode": "12211"
  },
  "to": {
    "name": "Mahmoud Fahmy", "phone": "01012345678", "country": "Egypt",
    "city": "Cairo", "street": "Al-Haram Street", "postalCode": "11511"
  },
  "package": { "weight": 5, "length": 30, "width": 20, "height": 15, "description": "" },
  "service": { "type": "international_standard", "pickupMethod": "home", "shipmentType": "International" },
  "additional": { "signature": true, "liquid": false, "insurance": true, "packaging": false },
  "rates": { "base": 73, "insurance": 15, "signature": 5, "packaging": 0, "total": 93 }
}
```

| Field | Type | Default when missing | Notes |
|-------|------|---------------------|-------|
| `from.*`, `to.*` | string | `""` | `name, phone, country, city, street, postalCode` |
| `package.weight/length/width/height` | number (or numeric string) | `0` | Coerced with `Number()` |
| `package.description` | string | `""` | Stored as `contentDescription` |
| `service.type` | string | `""` | **Service id**, e.g. `gulf_express` (see [§7](#7-pricing-reference)) |
| `service.pickupMethod` | `home` \| `postal_office` | `home` | |
| `service.shipmentType` | `Domestic` \| `IntraGulf` \| `International` | derived from countries | If sent, stored **as sent** (see [§10](#10-known-gaps)) |
| `additional.signature/liquid/insurance/packaging` | boolean | `false` | |
| `rates.base/insurance/signature/packaging/total` | number | `0` | Stored as-is by **draft** and **update**. Ignored by **finalize**, which recalculates |

### 4.3 Shipment (response, structured)

Every endpoint that returns a shipment uses this shape (built by `ShipmentRepository.transform`).

```json
{
  "id": 7,
  "trackingNumber": "TR482910375",
  "status": "finalized",
  "from": { "name": "...", "phone": "...", "country": "Saudi Arabia", "city": "...", "street": "...", "postalCode": "..." },
  "to":   { "name": "...", "phone": "...", "country": "Egypt", "city": "...", "street": "...", "postalCode": "..." },
  "package": { "weight": 5, "length": 30, "width": 20, "height": 15, "description": "" },
  "service": { "type": "international_standard", "shipmentType": "International", "pickupMethod": "home" },
  "options": { "signature": true, "liquid": false, "insurance": true, "packaging": false },
  "rate": { "base": 73, "total": 93, "signature": 5, "insurance": 15, "packaging": 0, "liquid": 0 },
  "createdAt": "2026-12-08T10:15:30.000Z",
  "updatedAt": "2026-12-08T10:15:30.000Z"
}
```

- `status` is `draft` or `finalized`.
- `rate.liquid` is **always 0**. The liquid fee is not stored in its own column, but it is included in `rate.total`.

### 4.4 Rate breakdown

Returned by `/api/rates` and the finalize endpoints.

```json
{ "baseCost": 73, "signatureCost": 5, "insuranceCost": 15, "packagingCost": 0, "liquidCost": 0 }
```

`baseCost` = service base price + weight × price-per-kg + pickup fee. See [§7](#7-pricing-reference).

---

## 5. Endpoints

Summary:

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/api/auth/register` | – | Create account and sign in |
| POST | `/api/auth/login` | – | Sign in |
| POST | `/api/auth/logout` | – | Sign out |
| GET | `/api/auth/me` | ✔ | Current user |
| POST | `/api/rules/sender` | – | Sender card rules |
| POST | `/api/rules/receiver` | – | Receiver card rules |
| POST | `/api/rules/package` | – | Package card rules, shipment type |
| POST | `/api/rules/service` | – | Services available for type and weight |
| POST | `/api/rules/additional-options` | – | Options card rules |
| POST | `/api/rates` | – | Price quote |
| GET | `/api/shipments` | ✔ | List own shipments |
| POST | `/api/shipments` | ✔ | Create draft from flat data (legacy) |
| POST | `/api/shipments/draft` | ✔ | Save draft |
| POST | `/api/shipments/finalize` | ✔ | Create and finalize in one step |
| GET | `/api/shipments/:id` | ✔ | Get one shipment |
| PUT | `/api/shipments/:id` | ✔ | Update a draft |
| DELETE | `/api/shipments/:id` | ✔ | Delete a shipment |
| POST | `/api/shipments/:id/finalize` | ✔ | Finalize an existing draft |
| GET | `/api/agent/health` | – | AI configuration check |
| POST | `/api/agent/chat` | ✔ | Tool-calling shipment agent |
| POST | `/api/assistant/ask` | ✔ | RAG answer over the docs |
| POST | `/api/assistant/search` | ✔ | Retrieval only |

---

### 5.1 Auth

#### `POST /api/auth/register`

Creates a user and sets the session cookie. The personal details become the user's default sender details.

**Request**

```json
{
  "email": "new.user@example.com",
  "password": "secret123",
  "fullName": "Sara Ali",
  "phone": "0791234567",
  "country": "Jordan",
  "city": "Amman",
  "street": "Rainbow Street",
  "postalCode": "11118"
}
```

| Field | Rule |
|-------|------|
| all 8 fields | required (non-empty) |
| `email` | matches `^[^\s@]+@[^\s@]+\.[^\s@]+$`; stored lower-cased |
| `password` | ≥ 6 chars; stored as bcrypt hash (10 rounds) |
| `fullName` | ≥ 2 chars |
| `phone` | 10–15 chars |
| `city` | ≥ 2 chars |
| `street` | ≥ 5 chars |
| `postalCode` | 3–10 chars |

Personal-detail rules come from `src/lib/rules/sender-card.json`. Only the **first** failing rule is returned.

**Responses**

| Status | Body |
|--------|------|
| 201 | `{ "message": "Registered successfully", "user": User }` + `Set-Cookie: auth_session=...` |
| 400 | `{ "error": "All fields are required" }` |
| 400 | `{ "error": "Invalid email format" }` |
| 400 | `{ "error": "Password must be at least 6 characters" }` |
| 400 | `{ "error": "<first sender-card rule message>" }`, e.g. `"Phone number must be between 10-15 digits"` |
| 409 | `{ "error": "Email is already registered" }` |
| 500 | `{ "error": "Failed to register user" }` |

**DB:** inserts one `User` row.

#### `POST /api/auth/login`

**Request**

```json
{ "email": "ksa@qacart.com", "password": "Test@1234" }
```

Email is lower-cased before lookup.

**Responses**

| Status | Body |
|--------|------|
| 200 | `{ "message": "Logged in successfully", "user": User }` + `Set-Cookie` |
| 400 | `{ "error": "Email and password are required" }` |
| 401 | `{ "error": "Invalid email or password" }` (same message for unknown email and wrong password) |
| 500 | `{ "error": "Login failed" }` |

**DB:** read only. There is no lockout or rate limit.

#### `POST /api/auth/logout`

No body. Always succeeds, signed in or not.

| Status | Body |
|--------|------|
| 200 | `{ "message": "Logged out successfully" }` + cookie deleted |

The JWT is not revoked server-side. A copied token stays valid until it expires.

#### `GET /api/auth/me`

| Status | Body |
|--------|------|
| 200 | `{ "user": User }` |
| 401 | `{ "error": "Unauthorized" }` |

---

### 5.2 Form rules

These drive the progressive shipment form. They are **public**, **read-only** (config files only, no DB access), and return the card definition from `src/lib/rules/*-card.json` with fields adjusted for the route. The field definitions are large and are documented in those JSON files. The tables below list only what each endpoint computes.

#### `POST /api/rules/sender`

**Request:** `{ "from": { "country": "Saudi Arabia" } }` (`from` is optional)

**Response 200:** the full `sender-card.json` object, with:

- `fields.senderCountry.options` = all 10 countries as `{ value, label }`
- `fields.senderStreet.required` (and `.validation.required`) = `true` if the sender country is Gulf

**500:** `{ "error": "Failed to load sender rules" }`

#### `POST /api/rules/receiver`

**Request:** `{ "from": { "country": "Kuwait" }, "to": { "country": "Iraq" } }`

**Response 200:** the `receiver-card.json` object plus:

| Key | Value |
|-----|-------|
| `fields.receiverCountry.options` | all 10 countries |
| `fields.receiverStreet.required` | `true` if receiver is Gulf |
| `enabled` | `true` |
| `validationErrors` | `{ "receiverCountry": "Shipping from Gulf countries to Iraq is not currently available" }` when sender is Gulf and receiver is Iraq, otherwise `{}` |
| `context` | `{ senderCountry, receiverCountry }` |

The Gulf→Iraq block is reported, not rejected: the status is still 200.

**500:** `{ "error": "Failed to load receiver rules" }`

#### `POST /api/rules/package`

**Request:** `{ "from": { "country": "Egypt" }, "to": { "country": "Saudi Arabia" } }`

**Response 200**

```json
{
  "cardName": "...", "title": "...", "enabled": true,
  "fields": { "...": "package-card.json fields, with weight.validation.max set and itemDescription toggled" },
  "shipmentType": "International",
  "maxWeight": 25,
  "maxDimension": 200,
  "context": { "senderCountry": "Egypt", "receiverCountry": "Saudi Arabia" }
}
```

- `fields.weight.validation.max` is set to the type's max weight (50 / 30 / 25).
- `fields.itemDescription.required` and `.visible` are `true` only for non-Gulf → Gulf.

| Status | Body |
|--------|------|
| 400 | `{ "error": "Sender and receiver countries are required" }` |
| 400 | `{ "error": "Invalid shipment type" }` |
| 500 | `{ "error": "Failed to load package rules" }` |

#### `POST /api/rules/service`

**Request:** `{ "shipmentType": "IntraGulf", "package": { "weight": 25 } }`

`package.weight` is optional. When it is present and numeric, services whose `maxWeight` is below it are dropped.

**Response 200**

```json
{
  "cardName": "...", "title": "...", "enabled": true,
  "shipmentType": "IntraGulf",
  "services": [
    { "id": "gulf_standard", "name": "Gulf Standard", "description": "...", "maxWeight": 30, "basePrice": 25, "pricePerKg": 1.5, "deliveryDays": 5 }
  ],
  "context": { "weight": 25 }
}
```

| Status | Body |
|--------|------|
| 400 | `{ "error": "shipmentType is required" }` |
| 400 | `{ "error": "Invalid shipment type" }` (not one of `Domestic`, `IntraGulf`, `International`) |
| 500 | `{ "error": "Failed to load service rules" }` |

An empty `services` array (every service too small for the weight) is still 200.

#### `POST /api/rules/additional-options`

**Request:** `{ "from": { "country": "Saudi Arabia" }, "to": { "country": "Egypt" }, "package": { "weight": 18 } }`

**Response 200:** `{ cardName, title, enabled: true, fields, context: { senderCountry, receiverCountry, weight } }`, where:

| Condition | Effect on `fields` |
|-----------|-------------------|
| receiver is Jordan or Egypt | `signatureRequired.checked = true`, `.disabled = true` |
| weight > 17 and sender ≠ Iraq | `pickupMethod.allowedValues = ["postal_office"]`, `defaultValue = "postal_office"`, `disabledValues = ["home"]` |
| otherwise | `pickupMethod.allowedValues = ["home","postal_office"]`, `defaultValue = "home"`, `disabledValues = []` |

**500:** `{ "error": "Failed to load additional options" }`

---

### 5.3 Rates

#### `POST /api/rates`

Price quote using the same calculator as finalize. Public, and does not touch the DB.

**Request**

```json
{
  "serviceId": "international_standard",
  "weight": 5,
  "senderCountry": "Saudi Arabia",
  "receiverCountry": "Egypt",
  "pickupMethod": "home",
  "signatureRequired": true,
  "containsLiquid": false,
  "insurance": true,
  "packaging": false
}
```

`serviceId`, `weight`, `senderCountry`, `receiverCountry` and `pickupMethod` are required. The four option flags default to `false`.

**Response 200**

```json
{
  "totalPrice": 93,
  "breakdown": { "baseCost": 73, "signatureCost": 5, "insuranceCost": 15, "packagingCost": 0, "liquidCost": 0 },
  "context": {
    "serviceName": "International Standard",
    "shipmentType": "International",
    "weight": 5,
    "senderCountry": "Saudi Arabia",
    "receiverCountry": "Egypt",
    "pickupMethod": "home"
  }
}
```

(50 + 5 × 3 + 8 Saudi home pickup = 73 base; + 5 signature + 15 insurance = 93.)

| Status | Body |
|--------|------|
| 400 | `{ "error": "All required fields must be filled" }` (also when `weight` is `0`) |
| 400 | `{ "error": "Weight 35kg exceeds service maximum of 30kg" }` |
| 404 | `{ "error": "Service not found" }` |
| 500 | `{ "error": "Failed to calculate price" }` |

This endpoint does **not** check that the service belongs to the route's shipment type, or any route rule (Gulf→Iraq, shipment-type weight limit). It only prices.

---

### 5.4 Shipments

All shipment endpoints require sign-in and only ever see the caller's own rows.

#### Lifecycle

```
            POST /draft ─────────┐
            POST /api/shipments ─┤
            agent create_draft ──┤
                                 ▼
                             [ draft ] ──PUT /:id──▶ [ draft ]
                                 │
                 POST /:id/finalize (validate + reprice)
                                 ▼
POST /finalize ─────────────▶ [ finalized ]   (cannot be edited)

DELETE /:id removes the row in either state.
```

#### `GET /api/shipments`

**Query parameters**

| Param | Values | Default |
|-------|--------|---------|
| `status` | `draft`, `finalized`, `all` | all |
| `shipmentType` | `Domestic`, `IntraGulf`, `International`, `all` | all |
| `sortBy` | `createdAt`, `totalCost`, `status` | `createdAt` |
| `sortOrder` | `asc`, `desc` | `desc` |
| `page` | integer ≥ 1 | `1` |
| `limit` | integer | `10` |

Example: `GET /api/shipments?status=draft&sortBy=totalCost&sortOrder=asc&page=1&limit=20`

**Response 200**

```json
{ "shipments": [Shipment], "total": 14, "page": 1, "limit": 20, "totalPages": 1 }
```

| Status | Body |
|--------|------|
| 401 | `{ "message": "Unauthorized" }` |
| 500 | `{ "error": "Failed to load shipments" }`, which is also the result for an unsupported `sortBy` column |

#### `POST /api/shipments/draft`

Saves a work-in-progress shipment. Validation is minimal: only that weight and dimensions, if present, are non-negative numbers. Business rules are not checked until finalize.

**Request:** [nested shipment payload](#42-shipment-payload-request-nested). Any part may be missing or empty. `rates` is stored as sent.

**Response 201**

```json
{ "success": true, "message": "Draft saved successfully", "shipment": Shipment }
```

| Status | Body |
|--------|------|
| 400 | `{ "error": "Invalid data format", "validationErrors": { "weight": "Weight must be a valid number" } }` |
| 401 | `{ "message": "Unauthorized" }` |
| 500 | `{ "error": "Failed to save draft" }` |

**DB:** inserts one `Shipment` with `status = "draft"`, `isDraft = true` and a new tracking number.

#### `POST /api/shipments/finalize`

Creates a shipment that is finalized immediately. Runs **full** validation ([§6](#6-validation-reference)) and **recalculates the price server-side**. Any `rates` in the body is ignored.

**Request:** [nested shipment payload](#42-shipment-payload-request-nested), all required fields filled.

**Response 201**

```json
{
  "success": true,
  "message": "Shipment finalized successfully",
  "shipment": Shipment,
  "rateBreakdown": RateBreakdown
}
```

| Status | Body |
|--------|------|
| 400 | `{ "error": "Validation failed", "validationErrors": { "receiverCountry": "Shipping from Gulf countries to Iraq is not currently available", "signatureRequired": "Signature is required when shipping to Egypt" } }` |
| 400 | `{ "error": "Failed to calculate cost", "details": "Service not found: foo" }` or `"Weight 25kg exceeds service maximum of 20kg"` |
| 400 | `{ "error": "Failed to finalize shipment", "details": "..." }` |
| 401 | `{ "message": "Unauthorized" }` |

**DB:** inserts a `Shipment` as draft, then updates it to `status = "finalized"`, `isDraft = false`. That is two writes and not a transaction.

#### `GET /api/shipments/:id`

| Status | Body |
|--------|------|
| 200 | `{ "shipment": Shipment }` |
| 400 | `{ "error": "Invalid shipment ID" }` |
| 401 | `{ "message": "Unauthorized" }` |
| 404 | `{ "error": "Shipment not found" }` (also for another user's shipment) |
| 500 | `{ "error": "Failed to load shipment" }` |

Note the wrapper: this returns `{ shipment }`. `PUT` returns the bare `Shipment`.

#### `PUT /api/shipments/:id`

Updates a **draft**. This is a **full replacement**, not a patch: any field missing from the payload is written as `""`, `0` or `false`. No business-rule validation. `rates` is stored as sent.

**Request:** [nested shipment payload](#42-shipment-payload-request-nested).

| Status | Body |
|--------|------|
| 200 | `Shipment` (not wrapped) |
| 400 | `{ "error": "Invalid shipment ID" }` |
| 400 | `{ "error": "Only drafts can be edited" }` |
| 400 | `{ "error": "Failed to update shipment", "details": "..." }` |
| 401 | `{ "message": "Unauthorized" }` |
| 404 | `{ "error": "Shipment not found" }` |

**DB:** updates every content and rate column of the `Shipment` row. `status`, `isDraft` and `trackingNumber` are unchanged, and `updatedAt` is bumped.

#### `DELETE /api/shipments/:id`

| Status | Body |
|--------|------|
| 200 | `{ "success": true, "message": "Shipment deleted successfully" }` (draft) |
| 200 | `{ "success": true, "message": "Shipment cancelled successfully" }` (finalized) |
| 400 | `{ "error": "Invalid shipment ID" }` |
| 401 | `{ "message": "Unauthorized" }` |
| 404 | `{ "error": "Shipment not found" }` |
| 500 | `{ "error": "Failed to delete shipment" }` |

**DB:** hard-deletes the row in **both** cases. "Cancelled" is only wording: there is no cancelled status and nothing is kept.

#### `POST /api/shipments/:id/finalize`

Finalizes an existing draft. Rebuilds form data from the stored row, runs full validation, recalculates the price, overwrites the stored rates, then marks the shipment finalized. A draft saved with stale or tampered prices is corrected here.

No request body.

**Response 200**

```json
{
  "success": true,
  "message": "Shipment finalized successfully",
  "shipment": Shipment,
  "rateBreakdown": RateBreakdown
}
```

| Status | Body |
|--------|------|
| 400 | `{ "error": "Invalid shipment ID" }` |
| 400 | `{ "error": "Shipment is already finalized" }` |
| 400 | `{ "error": "Validation failed", "validationErrors": {...}, "message": "This draft cannot be finalized because it contains data errors" }` |
| 400 | `{ "error": "Failed to calculate cost", "details": "..." }` |
| 401 | `{ "message": "Unauthorized" }` |
| 404 | `{ "error": "Shipment not found" }` |
| 500 | `{ "error": "Failed to finalize shipment", "details": "..." }` |

**DB:** two updates on the row: content and recalculated rates first, then `status = "finalized"` and `isDraft = false`.

#### `POST /api/shipments` (legacy)

Creates a draft from a **flat** body (the `ShipmentFormData` field names, e.g. `senderName`, `receiverCountry`, `weight`, `serviceType`, `signatureRequired`, `itemDescription`), with rates in `baseCost`, `insuranceCost`, `signatureCost`, `packagingCost` and `totalCost`. The UI does not call it.

No validation, no shipment-type derivation (a missing `shipmentType` is stored as `Domestic`), and client rates are stored as sent. Prefer `/api/shipments/draft`.

| Status | Body |
|--------|------|
| 201 | `Shipment` (not wrapped) |
| 400 | `{ "error": "Failed to create shipment", "details": "..." }`, e.g. a Prisma error for a missing required column |
| 401 | `{ "message": "Unauthorized" }` |

---

### 5.5 AI assistant & agent

These need `OPENROUTER_API_KEY` (otherwise 503) and, for anything that retrieves docs, an index built with `npm run ingest`. Models are set by `OPENROUTER_MODEL` and `OPENROUTER_EMBEDDING_MODEL`.

#### `GET /api/agent/health`

Public, free (never calls OpenRouter), and reports configuration only.

```json
{
  "ok": true,
  "apiKeyConfigured": true,
  "model": "openai/gpt-5.6-terra",
  "embeddingModel": "openai/text-embedding-3-small",
  "indexedChunks": 412,
  "hints": []
}
```

`ok` is `apiKeyConfigured && indexedChunks > 0`. `hints` explains what is missing.

#### `POST /api/agent/chat`

One turn of the tool-calling shipment agent, acting as the signed-in user.

**Request**

```json
{
  "message": "How much to send 5 kg from Riyadh to Cairo with insurance?",
  "history": [
    { "role": "user", "content": "Hi" },
    { "role": "assistant", "content": "Hello! How can I help?" }
  ],
  "formContext": {
    "values": { "receiverCountry": "Egypt", "weight": "5" },
    "completed": { "sender": true, "receiver": false, "package": false },
    "errors": {},
    "shipmentType": "International"
  }
}
```

| Field | Rule |
|-------|------|
| `message` | required, non-blank string, ≤ 4000 chars |
| `history` | optional; only `user`/`assistant` turns with string content are kept; last 10 only |
| `formContext` | optional; sent when the chat is opened on the shipment form. Enables the `read_form` and `propose_form_values` tools |

**Response 200**

```json
{
  "reply": "**Total:** $93.00 ...",
  "toolCalls": [
    { "name": "quote_price", "args": { "serviceId": "international_standard", "weight": 5 }, "result": "{...}" }
  ],
  "proposal": null,
  "model": "openai/gpt-5.6-terra",
  "latencyMs": 2140
}
```

`proposal` is `{ "values": {...}, "violations": {...} }` when the agent called `propose_form_values`. The UI shows it with an Apply button. The agent never writes to the form itself.

| Status | Body |
|--------|------|
| 400 | `{ "error": "message is required" }` |
| 400 | `{ "error": "message is too long (max 4000 characters)" }` |
| 401 | `{ "message": "Unauthorized" }` |
| 503 | `{ "error": "<missing API key message>" }` |
| 500 | `{ "error": "<model/tool error message>" }` |

**Agent tools** (`src/lib/server/ai/tools.ts`). Each is bound to the caller's `userId` on the server, and the model cannot choose another user.

| Tool | Reads / writes | Purpose |
|------|----------------|---------|
| `search_shipments` | reads `Shipment` | List own shipments (status/type filter, limit ≤ 50) |
| `get_shipment` | reads `Shipment` | One own shipment by `id` or `trackingNumber` |
| `quote_price` | config only | Calls the rate calculator |
| `check_rules` | config only | Runs the validators on a proposed shipment |
| `list_services` | config only | Services for a route and weight |
| `list_countries` | config only | Supported countries |
| `search_policy_docs` | reads `DocChunk` | RAG retrieval over the knowledge base |
| `create_draft_shipment` | **writes `Shipment`** | Two-step: first call validates and prices, a second call with `confirm: true` inserts a draft. Same validators as finalize, server-side price |
| `read_form` | request only | Returns the `formContext` (only when supplied) |
| `propose_form_values` | request only | Validates suggested receiver/package/service/option values and returns them as a proposal (sender fields are not writable) |

#### `POST /api/assistant/ask`

Answer a question from the indexed documentation, with numbered citations.

**Request:** `{ "question": "Can I ship liquids to Kuwait?", "k": 4 }` (`k` is optional, clamped to 1–10, default 4)

**Response 200**

```json
{
  "answer": "Yes. A $10.00 liquid fee applies [1] ...",
  "sources": [
    { "n": 1, "source": "stories/06-additional-options-stories.md", "heading": "US-052: ...", "score": 0.8123 }
  ],
  "model": "openai/gpt-5.6-terra",
  "latencyMs": 1830
}
```

With an empty index it returns 200 with an answer telling you to run `npm run ingest`, `sources: []` and `model: ""`.

| Status | Body |
|--------|------|
| 400 | `{ "error": "question is required" }` |
| 401 | `{ "message": "Unauthorized" }` |
| 503 | `{ "error": "<missing API key message>" }` |
| 500 | `{ "error": "..." }` |

#### `POST /api/assistant/search`

Retrieval only, with no chat model. Use it to test retrieval quality on its own. It still calls the embedding model, so it needs the key.

**Request:** `{ "query": "home pickup weight limit", "k": 4, "minScore": 0.3 }` (`k` is 1–10, default 4; `minScore` defaults to 0)

**Response 200**

```json
{
  "query": "home pickup weight limit",
  "k": 4,
  "minScore": 0.3,
  "indexedChunks": 412,
  "results": [
    { "id": 88, "source": "stories/...md", "heading": "...", "content": "...", "score": 0.84 }
  ]
}
```

Errors are as for `/ask`, with `"query is required"`.

The retriever caches all chunks in memory on first use. After re-running `npm run ingest`, restart the server.

---

## 6. Validation reference

`validateCompleteShipment()` runs on both finalize endpoints (and, without the service checks, in the agent's `create_draft_shipment`). All failing fields are returned together in `validationErrors`. If two rules fail on the same field, the later rule's message wins.

The shipment type used for the weight limit is **derived from the countries**, not taken from the payload.

| Field key | Rule | Message |
|-----------|------|---------|
| `senderName` / `receiverName` | ≥ 2 chars (trimmed) | `Sender name must be at least 2 characters` |
| `senderPhone` / `receiverPhone` | present, ≥ 10 digits after stripping non-digits | `Sender phone number is required` / `Phone number must contain at least 10 digits` |
| `senderCountry` / `receiverCountry` | present | `Sender country is required` |
| `senderCity` / `receiverCity` | ≥ 2 chars | `Sender city must be at least 2 characters` |
| `senderPostalCode` / `receiverPostalCode` | ≥ 3 chars | `Sender postal code must be at least 3 characters` |
| `senderStreet` / `receiverStreet` | required when that country is Gulf | `Street address is required for Gulf countries` |
| `receiverCountry` | Gulf sender cannot ship to Iraq | `Shipping from Gulf countries to Iraq is not currently available` |
| `weight` | > 0 and ≤ type max (Domestic 50, IntraGulf 30, International 25) | `Weight must be greater than 0 kg` / `Weight cannot exceed 25 kg for International shipments` |
| `length` / `width` / `height` | > 0 and ≤ 200 | `Length must be greater than 0 cm` / `Length cannot exceed 200 cm` |
| `itemDescription` | non-Gulf → Gulf: ≥ 5 chars | `Item description is required (minimum 5 characters) when shipping from outside the Gulf into a Gulf country` |
| `signatureRequired` | must be `true` when receiver is Jordan or Egypt | `Signature is required when shipping to Egypt` |
| `pickupMethod` | weight > 17 and sender ≠ Iraq → cannot be `home` | `Home pickup is not available for packages over 17 kg. Please choose drop off at a postal office` |
| `serviceType` / `shipmentType` / `pickupMethod` | present | `Service type is required` / ... |

After validation the rate calculator also enforces the **service's** own `maxWeight` (e.g. Gulf Express 20 kg). It reports a failure as `"Failed to calculate cost"`, not as a validation error.

**Shipment type** (`determineShipmentType`):

| Sender → Receiver | Type |
|-------------------|------|
| same country | `Domestic` |
| Gulf → Gulf | `IntraGulf` |
| anything else | `International` |

The `stories/README.md` summary (copied into `knowledge-base-2/README.md`) says "Non-Gulf to Gulf" is IntraGulf, but the code classifies it as **International**. See [§10](#10-known-gaps).

---

## 7. Pricing reference

Source files: `src/lib/rules/service-card.json` and `src/lib/rules/pricing.json`.

```
baseCost   = service.basePrice + weight × service.pricePerKg + pickupFee(senderCountry, pickupMethod)
totalPrice = baseCost + signature + liquid + insurance + packaging
```

**Services**

| `serviceId` | Type | Base | Per kg | Max kg | Days |
|-------------|------|------|--------|--------|------|
| `domestic_standard` | Domestic | 15 | 0.50 | 50 | 3 |
| `domestic_express` | Domestic | 30 | 1.00 | 30 | 1 |
| `gulf_standard` | IntraGulf | 25 | 1.50 | 30 | 5 |
| `gulf_express` | IntraGulf | 45 | 2.50 | 20 | 2 |
| `international_economy` | International | 35 | 2.00 | 25 | 10 |
| `international_standard` | International | 50 | 3.00 | 25 | 7 |

**Pickup fees** (by **sender** country)

| Country | `home` | `postal_office` |
|---------|--------|-----------------|
| Saudi Arabia | 8.00 | 3.00 |
| United Arab Emirates | 10.00 | 3.00 |
| Kuwait | 7.00 | 2.50 |
| Bahrain | 6.00 | 2.00 |
| Oman | 7.00 | 2.50 |
| Qatar | 8.00 | 3.00 |
| Jordan | 12.00 | 4.00 |
| Lebanon | 12.00 | 4.00 |
| Egypt | 15.00 | 5.00 |
| Iraq | 18.00 | 6.00 |
| any other (default) | 20.00 | 8.00 |

**Option fees:** signature 5.00, liquid 10.00, insurance 15.00, packaging 8.00.

---

## 8. Database

- **Engine:** SQLite, file set by `DATABASE_URL` (default `prisma/dev.db`).
- **ORM:** Prisma 5. Schema in `prisma/schema.prisma`.
- **Migrations:** none. The schema is applied with `prisma db push` (part of `npm run setup`). After changing `schema.prisma`, run `npx prisma db push` and restart the server. `npm run reset` deletes the DB file and rebuilds and reseeds it.
- **Access rule:** application code reads and writes `User` and `Shipment` only through the repositories in `src/lib/server/repositories/`. `DocChunk` is written only by `scripts/ingest.ts` and read by the retriever.

### Relationships

```
User 1 ──── * Shipment        (Shipment.userId → User.id, ON DELETE CASCADE)
DocChunk                      (standalone)
```

### 8.1 `User`

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | Int | PK, autoincrement | |
| `email` | String | unique, indexed | Lower-cased on write |
| `password` | String | | bcrypt hash; never returned by the API |
| `fullName` | String | | Default sender name |
| `phone` | String | | |
| `country` | String | | |
| `city` | String | | |
| `street` | String | | |
| `postalCode` | String | | |
| `createdAt` | DateTime | default `now()` | |
| `updatedAt` | DateTime | `@updatedAt` | Set by Prisma on every update |

### 8.2 `Shipment`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| `id` | Int | autoincrement | PK |
| `trackingNumber` | String | | Unique, indexed. `TR` + 9 digits, random, generated on insert, never changes |
| `userId` | Int | | FK → `User.id`, indexed, cascade delete |
| `senderName`, `senderStreet`, `senderCity`, `senderPostalCode`, `senderCountry`, `senderPhone` | String | | API `from.*` |
| `receiverName`, `receiverStreet`, `receiverCity`, `receiverPostalCode`, `receiverCountry`, `receiverPhone` | String | | API `to.*` |
| `weight` | Float | | kg |
| `length`, `width`, `height` | Float | | cm |
| `contentDescription` | String | `""` | API `package.description` / form `itemDescription` |
| `shipmentType` | String | `"Domestic"` | `Domestic` \| `IntraGulf` \| `International` |
| `pickupMethod` | String | `"home"` | `home` \| `postal_office` |
| `serviceType` | String | | Service **id**, e.g. `gulf_express` |
| `signatureRequired` | Boolean | `false` | |
| `containsLiquid` | Boolean | `false` | |
| `insurance` | Boolean | `false` | |
| `packaging` | Boolean | `false` | |
| `price` | Float | | Always written equal to `totalCost` |
| `baseCost` | Float | `0` | Service + weight + pickup fee |
| `insuranceCost` | Float | `0` | |
| `signatureCost` | Float | `0` | |
| `packagingCost` | Float | `0` | |
| `totalCost` | Float | `0` | Includes the liquid fee (no `liquidCost` column) |
| `isDraft` | Boolean | `false` | Mirrors `status` (`true` ⇔ `draft`) |
| `status` | String, indexed | `"Pending"` | The app only writes `draft` and `finalized`. `Pending` appears only if a row is inserted without a status |
| `createdAt` | DateTime, indexed | `now()` | |
| `updatedAt` | DateTime | `@updatedAt` | |
| `estimatedDelivery` | DateTime? | null | **Not written by any code** |
| `actualDelivery` | DateTime? | null | **Not written by any code** |

Indexes: `trackingNumber`, `status`, `createdAt`, `userId`.

### 8.3 `DocChunk`

The RAG index. It is rebuilt wholesale and never edited row by row.

| Column | Type | Notes |
|--------|------|-------|
| `id` | Int | PK |
| `source` | String | Indexed. File path, e.g. `stories/09-business-rules-stories.md` or `src/lib/rules/pricing.json` |
| `heading` | String | Nearest markdown heading, used in citations |
| `content` | String | Chunk text (~900 chars, 120 overlap) |
| `embedding` | String | JSON array of floats. SQLite has no vector type, so cosine similarity is computed in JS |
| `createdAt` | DateTime | |

---

## 9. When each table is written

`updatedAt` is set automatically on every update below.

### `User`

| Trigger | Operation | Columns |
|---------|-----------|---------|
| `POST /api/auth/register` | INSERT | all |
| `npm run seed` / `npm run setup` / `npm run reset` | DELETE all, then INSERT the 5 test users | all |
| Deleting a user | DELETE, **cascades to all their shipments** | n/a. `userRepository.update()` and `.delete()` exist, but no endpoint calls them |

Login, logout and `/me` only read. Every authenticated request reads the user once (in `hooks.server.ts`).

### `Shipment`

| Trigger | Operation | What changes |
|---------|-----------|--------------|
| `POST /api/shipments/draft` | INSERT | All content columns, client-sent rates, `status=draft`, `isDraft=true`, new `trackingNumber` |
| `POST /api/shipments` (legacy) | INSERT | As above, from the flat body |
| Agent `create_draft_shipment` with `confirm: true` | INSERT | As above, but validated and with server-calculated rates |
| `POST /api/shipments/finalize` | INSERT, then UPDATE | Insert as draft with server-calculated rates, then `status=finalized`, `isDraft=false` |
| `PUT /api/shipments/:id` (drafts only) | UPDATE | All content and rate columns, replaced from the payload |
| `POST /api/shipments/:id/finalize` | UPDATE ×2 | Content re-saved and rates **recalculated**, then `status=finalized`, `isDraft=false` |
| `DELETE /api/shipments/:id` | DELETE | Row removed (draft or finalized) |
| User deleted | DELETE (cascade) | All the user's shipments |
| `npm run seed` | DELETE all, then INSERT 6 samples | 5 finalized + 1 draft |

Reads: `GET /api/shipments`, `GET /api/shipments/:id`, the `/shipments` and `/shipments/[id]` page loads (up to 100 rows, filters from `?status=` and `?type=`), and the agent's `search_shipments` / `get_shipment` tools.

A **finalized** shipment is never updated again. The only remaining operation on it is DELETE.

### `DocChunk`

| Trigger | Operation |
|---------|-----------|
| `npm run ingest` | DELETE all, then bulk INSERT every chunk from `stories/*.md` (README excluded; subfolders and `knowledge-base-2/` are not read) and `src/lib/rules/*.json` |

Read by `/api/assistant/*` and the agent's `search_policy_docs` tool, cached in memory per server process. Seeding does **not** touch this table.

---

## 10. Known gaps

Behaviour that is easy to trip over, found while writing this reference. Each needs either a fix or a decision to keep it.

| # | Area | Behaviour |
|---|------|-----------|
| 1 | `PUT /api/shipments/:id` | Full replacement: omitted fields are blanked. Client-sent `rates` are stored without checking (they are corrected only if the draft is later finalized by id) |
| 2 | `POST /api/shipments/draft`, `PUT` | `service.shipmentType` is stored as sent, so it can disagree with the countries. Validation uses the derived type |
| 3 | `DELETE` on finalized | Message says "cancelled", but the row is hard-deleted. There is no cancelled status |
| 4 | `POST /api/shipments` | Unvalidated legacy create with client prices. Not used by the UI; candidate for removal |
| 5 | Shipment type | Non-Gulf → Gulf is `International` in code, but the `stories/README.md` summary table says IntraGulf |
| 6 | `POST /api/rates` | Accepts a service from any shipment type for any route (e.g. `domestic_standard` for an international route) |
| 7 | `POST /api/shipments/finalize` | Insert and finalize are two writes without a transaction. A failure in between leaves a draft |
| 8 | Schema | `status` defaults to `"Pending"`, which the app never uses. `estimatedDelivery` / `actualDelivery` are never set. `price` duplicates `totalCost`. There is no `liquidCost` column |
| 9 | Tracking numbers | Random with no retry. A collision would fail the insert on the unique index |
| 10 | Errors | 401 from protected routes is `{ "message" }`, while every other error is `{ "error" }` |
| 11 | Auth | Logout doesn't revoke the JWT. There is no login rate limit. A fallback JWT secret is used when `JWT_SECRET` is unset |
