# ShipTest – E2E tests (Playwright)

This folder is the end-to-end test suite of the ShipTest app. It lives in the app's repo, so a change to the app and the tests for it go into the same pull request.

Happy-path UI automation for the main ShipTest user journeys, using Playwright Test, TypeScript and the Page Object Model.

New to the project? Read the **[Junior QA guide](docs/GUIDE.md)** first: it explains every folder with diagrams.

## Run
```bash
cd e2e                      # from the ship-app root
npm install
npx playwright install chromium
cp .env.example .env        # BASE_URL=http://localhost:3000
npm test                    # starts the app (one folder up) automatically if it isn't running
npm run test:smoke          # only tests tagged @smoke
npm run test:auth           # only @auth   (register, login, logout)
npm run test:shipments      # only @shipments
npm run test:headed         # watch the browser
npm run test:ui             # interactive UI mode
npm run test:debug          # step through with the Playwright Inspector
npm run report              # open the last HTML report
npm run typecheck           # TypeScript check, no tests run
```

## CI and Slack report
`.github/workflows/e2e.yml` runs the suite on **every pull request to `main`**, every push to `main` and on demand (Actions → E2E tests → Run workflow). After the tests, **always** (pass, fail, or setup broke):

1. The full HTML report, with a **video of every test**, is published to the public site
   [a-ehab.github.io/qa-cart-reports/ship-app-e2e/](https://a-ehab.github.io/qa-cart-reports/ship-app-e2e/) (newest 30 runs), so anyone can open it from Slack without a GitHub login.
2. A Slack message is posted with:
   - a **Status** section: two lines in plain English saying what happened, what it means for the PR and what to do next;
   - the numbers (total, passed, failed, flaky, skipped, duration);
   - **test records**: every test with its result and time, grouped by area, with the error for failures;
   - buttons to the full report, the pull request and the GitHub run.
3. The report, traces and videos are also attached to the GitHub run for 14 days.

| Script | Does |
|---|---|
| `scripts/results.mjs` | Reads `reports/results.json` and writes the Status explanation |
| `scripts/slack-report.mjs` | Builds and sends the Slack message (`DRY_RUN=1` prints it instead) |
| `scripts/publish-report.mjs` | Copies the report into the Pages site and rebuilds its index |

Repo secrets needed: `SLACK_WEBHOOK_URL` and `REPORTS_DEPLOY_KEY` (write deploy key of `a-ehab/qa-cart-reports`).
Pull requests from forks get no secrets from GitHub, so they run the tests but cannot publish or post to Slack.

## Structure
| Folder | Holds |
|---|---|
| `tests/` | The tests, grouped by area (`auth/`, `shipments/`). Test data and assertions live here. |
| `pages/` | Page objects: locators and user actions for one page. No assertions, no test data. |
| `components/` | Parts shared by several pages or repeated on one page (sidebar, form, table row, dialogs). |
| `fixtures/` | Custom Playwright fixtures: page objects, API helpers, a logged-in user, the promo pop-up handler. |
| `api/` | API helpers for fast test setup only (create a user, a draft). Never used for the checks themselves. |
| `models/` | TypeScript types (shapes) of users and shipments. No values. |
| `test-data/` | Factories that build fresh, unique test data (e.g. a new user). |
| `docs/` | The junior QA guide. |
| `scripts/` | CI helpers: publish the report, post to Slack. |

## House rules
1. **Locators use `data-testid` only** (`getByTestId(...)`). If an element has no test id, add one to the app component under `../src` in the same pull request as the test.
2. **Every locator has a comment** saying what it is on screen.
3. **Use only auto-retrying (web-first) assertions**, such as `await expect(locator).toHaveText(...)`, `toBeVisible()` or `expect(page).toHaveURL(...)`. Never `expect(await locator.textContent())...`.
4. **Data the test acts on or checks is written in the test.** Background data (e.g. "some logged-in user") comes from `test-data/` factories or fixtures.
5. **Assertions stay in the test.** Pages and components never call `expect`.
6. **Tests are atomic.** Each test creates its own data (unique user, its own shipments), does not depend on another test, and can run alone, in any order and in parallel.
7. **Set up through the API, test through the UI.** If a test is about deleting a draft, create the draft with the API and only click through the delete.
8. **Name tests after their ID and title** and break them into `test.step(...)`s that read like the manual test case.
9. **Tag tests**: `@smoke` for the must-pass set, plus the area (`@auth`, `@shipments`).
10. **Never use fixed waits** (`waitForTimeout`). Open pages through each page's `goto()`, which waits until the app has hydrated.
11. **Import `test` and `expect` from `@fixtures/index`**, not from `@playwright/test`, so the custom fixtures are available.

## Journeys (happy path)
| ID | Journey | File | Tags |
|---|---|---|---|
| REG-001 | Register a new user | `tests/auth/register.spec.ts` | @auth @smoke |
| LOG-001 | Log in with valid credentials | `tests/auth/login.spec.ts` | @auth @smoke |
| LOGOUT-001 | Log out from the sidebar | `tests/auth/logout.spec.ts` | @auth @smoke |
| SHIP-001 | Create and finalize a domestic shipment | `tests/shipments/create-shipment.spec.ts` | @shipments @smoke |
| SHIP-002 | Save a new shipment as a draft | `tests/shipments/create-shipment.spec.ts` | @shipments @smoke |
| DRAFT-001 | Edit a draft, save it, finalize it from the list | `tests/shipments/manage-draft.spec.ts` | @shipments @smoke |
| DRAFT-002 | Delete a draft from the list | `tests/shipments/manage-draft.spec.ts` | @shipments |
| DETAILS-001 | View a finalized shipment from the list | `tests/shipments/shipment-details.spec.ts` | @shipments @smoke |

## Known app behaviour the tests work around
- **Finalize while editing a draft does not finalize** (knowledge base, form flow #20): in `/?edit=<id>` both buttons only update the draft. DRAFT-001 therefore saves the edit and finalizes from the list.
- **Random "Special Offer!" pop-up** on My Shipments: closed automatically by `page.addLocatorHandler` in `fixtures/index.ts`.
