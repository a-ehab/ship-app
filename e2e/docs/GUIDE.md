# ShipTest Automation – A Guide for Junior QA Engineers

> **Who this is for:** QA engineers who know how to test manually and want to understand how this automation project works.
> **How to read it:** top to bottom. Each section has a picture first, then plain words.
> **Tip:** open this file on GitHub or in VS Code (Markdown preview, `Ctrl+Shift+V`) to see the diagrams.

---

## 1. What is this project, in one minute?

ShipTest is a web app for creating shipments. A manual tester would open the browser, sign up, fill in a form, click buttons and check what the screen shows.

**This project does exactly the same thing, but with code.** A tool called **Playwright** opens a real browser and clicks, types and checks the screen for us. One command runs all the checks in about 20 seconds, as often as we want.

```mermaid
flowchart LR
    A["👩‍💻 You run<br/><b>npm test</b>"] --> B["🎭 Playwright<br/>reads the tests"]
    B --> C["🌐 Opens a real browser<br/>(Chromium)"]
    C --> D["🚚 ShipTest app<br/>localhost:3000"]
    D --> E{"Did the screen show<br/>what we expected?"}
    E -- Yes --> F["✅ Test passed"]
    E -- No --> G["❌ Test failed<br/>+ screenshot, video, trace"]
```

| Manual testing word | Automation word in this project |
|---|---|
| Test case | `test('REG-001 ...')` inside a `*.spec.ts` file |
| Test step | `test.step('Open the Sign Up page', ...)` |
| Expected result | `expect(...)` (an **assertion**) |
| Test data | The values written at the top of each test |
| "Find the email field" | A **locator**: `page.getByTestId('login-email-input')` |
| Precondition ("a user exists") | **Setup**, usually done through the API or a **fixture** |

---

## 2. The map: what is in each folder?

```mermaid
flowchart TB
    subgraph PROJECT["📁 playwright-qa/"]
        direction TB
        TESTS["📁 <b>tests/</b><br/>The test cases<br/>(what to check)"]
        FIX["📁 <b>fixtures/</b><br/>Ready-made helpers that<br/>every test can ask for"]
        PAGES["📁 <b>pages/</b><br/>One class per screen<br/>(where things are + actions)"]
        COMP["📁 <b>components/</b><br/>Parts used on several screens<br/>(sidebar, form, table row, dialogs)"]
        API["📁 <b>api/</b><br/>Fast setup through the API<br/>(create user, create draft)"]
        DATA["📁 <b>test-data/</b><br/>Builds fresh, unique data"]
        MODELS["📁 <b>models/</b><br/>Shapes of the data<br/>(what a User / Shipment has)"]
        CONFIG["⚙️ <b>playwright.config.ts</b><br/>Browser, base URL, reports,<br/>starts the app"]
    end

    TESTS --> FIX
    FIX --> PAGES
    FIX --> API
    FIX --> DATA
    PAGES --> COMP
    API --> MODELS
    DATA --> MODELS
    CONFIG -.-> TESTS
```

| Folder / file | Simple meaning | Example |
|---|---|---|
| `tests/auth/` | Tests for sign-up, log-in, log-out | `login.spec.ts` |
| `tests/shipments/` | Tests for shipments | `create-shipment.spec.ts` |
| `pages/` | "Where is everything on this screen, and what can a user do here?" | `LoginPage.ts` |
| `components/` | The same idea, for a piece that is reused | `SidebarComponent.ts` |
| `fixtures/index.ts` | A "toolbox" handed to each test | `loggedInUser`, `loginPage` |
| `api/` | Shortcuts that create data without the UI | `ShipmentsApi.createDraft()` |
| `test-data/factories.ts` | Makes a new user with a unique email every time | `buildUser()` |
| `models/` | Describes what fields a user/shipment has (no values) | `ReceiverInfo` |
| `playwright.config.ts` | Settings for the whole project | base URL, reports, video on failure |
| `.env` | Your local settings (not in Git) | `BASE_URL=http://localhost:3000` |

---

## 3. The Page Object Model (POM), explained simply

Imagine 20 tests that all type into the email field. If a developer renames that field, you would have to fix 20 tests.

With POM, **only one file knows where the email field is**: `pages/LoginPage.ts`. Tests just say "log in with this email and password". If the field changes, you fix one line.

```mermaid
flowchart LR
    subgraph T["🧪 Test (tests/auth/login.spec.ts)"]
        T1["loginPage.login(email, password)"]
        T2["expect(homePage.title)<br/>.toHaveText('Create a New Shipment')"]
    end
    subgraph P["📄 Page object (pages/LoginPage.ts)"]
        P1["emailInput = getByTestId('login-email-input')"]
        P2["passwordInput = getByTestId('login-password-input')"]
        P3["submitButton = getByTestId('login-submit-button')"]
        P4["login() = fill email, fill password, click"]
    end
    subgraph A["🌐 App (ship-app login page)"]
        A1["&lt;input data-testid='login-email-input'&gt;"]
        A2["&lt;input data-testid='login-password-input'&gt;"]
        A3["&lt;button data-testid='login-submit-button'&gt;"]
    end
    T1 --> P4
    P1 --> A1
    P2 --> A2
    P3 --> A3
```

**The split of jobs:**

| Lives in the **test** | Lives in the **page object** |
|---|---|
| Test data (which email, which city) | Locators (where things are) |
| Assertions (`expect`) – the expected results | Actions (`login()`, `fillReceiver()`, `saveDraft()`) |
| Steps that read like the manual test case | No data, no `expect` |

### Pages vs components

```mermaid
flowchart TB
    HP["📄 HomePage"] --> SB["🧩 SidebarComponent"]
    HP --> SF["🧩 ShipmentFormComponent"]
    SP["📄 ShipmentsPage"] --> SB
    SP --> ROW["🧩 ShipmentRowComponent<br/>(one table row)"]
    SP --> DM["🧩 DeleteModalComponent"]
    FX["🧰 fixtures"] --> PM["🧩 PromoModalComponent"]
    LP["📄 LoginPage"]
    RP["📄 RegisterPage"]
    DP["📄 ShipmentDetailsPage"]
    BP["📄 BasePage<br/>(parent of all pages)"] -.-> HP & SP & LP & RP & DP
```

- A **page** = a whole screen with its own URL (`/login`, `/shipments`).
- A **component** = a part that appears on several screens (the sidebar) or many times on one screen (each table row).
- **BasePage** = the parent of every page. It has `open()`, which opens a URL **and waits until the app is ready** (see section 7).

---

## 4. Locators: how we find things on the screen

We find elements **only by `data-testid`**, a hidden label developers put on elements just for tests:

```html
<input data-testid="login-email-input" type="email" />
```

```ts
/** "Email" text field. */
this.emailInput = page.getByTestId('login-email-input');
```

**Why `data-testid` and not CSS classes or text?**

| Way to find an element | Breaks when… |
|---|---|
| CSS class `.btn-primary` | a designer changes the styling |
| XPath `//div[3]/button[2]` | anyone moves anything on the page |
| Text `"Log In"` | the text is reworded or translated |
| ✅ `data-testid="login-submit-button"` | only if someone deliberately removes it |

**Naming pattern:** `<page or area>-<what it is>-<type>`, e.g. `login-email-input`, `shipments-success-message`, `details-total-cost`.
Every locator in `pages/` and `components/` has a comment above it saying what it is on the screen.

**Finding something inside one row:** `ShipmentRowComponent` searches *inside* its row, so `row.status` is the status of **that** row, not the first one on the page:

```ts
const row = shipmentsPage.rowFor('Omar Al-Qahtani'); // the row whose receiver is Omar
await expect(row.status).toHaveText('Finalized');
```

---

## 5. Anatomy of a test

```ts
test('LOG-001 Log in with valid credentials', async ({ page, authApi, loginPage, homePage }) => {
  const user = buildUser({ fullName: 'Sara Al-Harbi' });         // ① test data

  await test.step('Setup: create the user through the API', async () => {
    await authApi.register(user);                                  // ② precondition (fast, via API)
  });

  await test.step('Open the Log In page', async () => {
    await loginPage.goto();                                        // ③ action
    await expect(loginPage.title).toBeVisible();                   // ④ check
  });

  await test.step('Log in with the email and password', async () => {
    await loginPage.login(user.email, user.password);              // ③ action
  });

  await test.step('The user lands on the home page, logged in', async () => {
    await expect(page).toHaveURL('/');                             // ④ expected results
    await expect(homePage.sidebar.userEmail).toHaveText(user.email);
  });
});
```

1. **Test data**: what this test uses. Visible right in the test.
2. **Setup**: the precondition. Done through the API because it is not what we are testing, and it is 10× faster.
3. **Actions**: the steps, using page objects.
4. **Assertions**: the expected results.

`{ page, authApi, loginPage, homePage }` are **fixtures**: the test simply asks for them by name (next section).

---

## 6. Fixtures: the toolbox each test receives

```mermaid
sequenceDiagram
    participant PW as 🎭 Playwright
    participant FX as 🧰 fixtures/index.ts
    participant T as 🧪 Your test
    participant APP as 🚚 ShipTest

    PW->>FX: Test asks for { loggedInUser, shipmentsPage }
    FX->>FX: buildUser() → new user, unique email
    FX->>APP: POST /api/auth/register (with the browser's cookies)
    APP-->>FX: 200 OK + login cookie → browser is now logged in
    FX->>FX: addLocatorHandler(promo pop-up → click Close)
    FX->>T: here is loggedInUser and shipmentsPage
    T->>APP: clicks, types, checks…
    T-->>PW: done (pass / fail)
```

| Fixture | What the test gets |
|---|---|
| `loginPage`, `registerPage`, `homePage`, `shipmentsPage`, `shipmentDetailsPage` | A ready page object |
| `authApi` | API helper on its **own** cookies: creates a user but the browser stays **logged out** (used by LOG-001) |
| `shipmentsApi` | API helper sharing the **browser's** cookies: creates shipments for the logged-in user |
| `loggedInUser` | A brand-new user, already logged in in the browser |
| `autoClosePromo` | Runs automatically for every test: closes the random "Special Offer!" pop-up |

**Why it matters:** without fixtures every test would start with 5–10 lines of the same setup. With fixtures, it just asks: "give me a logged-in user".

---

## 7. Waiting: why there is no `sleep` anywhere

Web pages load in pieces. A bad test says "wait 3 seconds", which is either too long (slow) or too short (flaky).
Playwright waits **smartly**: it retries until the condition is true or a timeout is reached.

```mermaid
flowchart LR
    A["await expect(row.status)<br/>.toHaveText('Finalized')"] --> B{"Is the text<br/>'Finalized' yet?"}
    B -- "No (still 'Draft')" --> C["wait a moment,<br/>look again"] --> B
    B -- Yes --> D["✅ continue"]
    B -- "Still no after 5 s" --> E["❌ fail with a clear message"]
```

- **Actions wait too:** `fill()` waits until the field is visible and enabled. That is why we can fill the Package card even though it unlocks only after the Receiver card is complete.
- **Hydration wait:** the app first shows plain HTML, then a moment later "switches on" its buttons (called *hydration*). A click before that is lost. `BasePage.open()` waits for the app's "I'm ready" signal (`<html data-hydrated="true">`), so this can never happen.
- ❌ Never: `page.waitForTimeout(3000)`; ❌ never: `expect(await locator.textContent()).toBe(...)` (it checks once, no retry).

---

## 8. Setup through the API, test through the UI

To test "delete a draft", we need a draft to exist first. Creating it by clicking through the whole form would be slow and would test the form again. So:

```mermaid
flowchart LR
    subgraph SETUP["⚡ Setup (API, ~50 ms)"]
        S1["POST /api/auth/register"] --> S2["POST /api/shipments/draft"]
    end
    subgraph UI["🖱️ What we are testing (UI)"]
        U1["Open My Shipments"] --> U2["⋮ → Delete"] --> U3["Confirm"] --> U4["✅ List is empty"]
    end
    SETUP --> UI
```

**Rule:** the part we are *testing* is always done through the UI, like a real user. Only the *preconditions* use the API.

---

## 9. Atomic tests: every test stands alone

```mermaid
flowchart TB
    subgraph W1["Worker 1"]
        A1["SHIP-001<br/>user qa-…-111@qacart.com"]
    end
    subgraph W2["Worker 2"]
        A2["DRAFT-002<br/>user qa-…-222@qacart.com"]
    end
    subgraph W3["Worker 3"]
        A3["LOG-001<br/>user qa-…-333@qacart.com"]
    end
    W1 ~~~ W2 ~~~ W3
```

- Every test creates **its own user** (unique email), so it starts with an empty shipment list and nobody else's data.
- Tests never depend on each other ("run test 1 before test 2" is forbidden).
- Because of that, all tests run **in parallel** (8 at once), in any order, and give the same result every time.

---

## 10. The journeys we cover (happy path)

```mermaid
flowchart LR
    REG["REG-001<br/>Sign up"] --> HOME["Home:<br/>shipment form"]
    LOGIN["LOG-001<br/>Log in"] --> HOME
    HOME -- "SHIP-001<br/>Finalize" --> LIST["My Shipments"]
    HOME -- "SHIP-002<br/>Save as draft" --> LIST
    LIST -- "DRAFT-001<br/>Edit → save → finalize" --> LIST
    LIST -- "DRAFT-002<br/>Delete draft" --> LIST
    LIST -- "DETAILS-001<br/>View" --> DET["Shipment details"]
    HOME -- "LOGOUT-001<br/>Log out" --> OUT["Log In page"]
```

| ID | What it proves | Setup |
|---|---|---|
| REG-001 | A new user can sign up and is logged in | none |
| LOG-001 | An existing user can log in | user via API |
| LOGOUT-001 | Log out ends the session | `loggedInUser` |
| SHIP-001 | A shipment can be created and finalized; price is right ($24.00) | `loggedInUser` |
| SHIP-002 | A shipment can be saved as a draft | `loggedInUser` |
| DRAFT-001 | A draft can be edited, saved and finalized from the list | draft via API |
| DRAFT-002 | A draft can be deleted | draft via API |
| DETAILS-001 | The details page shows the right data and cost | finalized shipment via API |

---

## 11. Running the tests and reading the results

| I want to… | Command |
|---|---|
| Run everything | `npm test` |
| Run only the must-pass set | `npm run test:smoke` |
| Run one file | `npx playwright test tests/auth/login.spec.ts` |
| Run one test by name | `npx playwright test -g "LOG-001"` |
| Watch the browser | `npm run test:headed` |
| Click through tests in a UI | `npm run test:ui` |
| Pause and step through | `npm run test:debug` |
| See the last report | `npm run report` |

**When a test fails**, Playwright keeps three things in `test-results/<test name>/`:

| File | Use it to… |
|---|---|
| `test-failed-1.png` | see the screen at the moment it failed |
| `video.webm` | watch the whole test |
| `trace.zip` | open with `npx playwright show-trace <file>`: every step, every click, the page at each moment, network calls |

```mermaid
flowchart LR
    F["❌ Test failed"] --> R["npm run report"] --> S["Open the failed test"] --> TR["Open the Trace"] --> Q{"Bug in the app<br/>or in the test?"}
    Q -- App --> BUG["Log a bug with<br/>video + trace"]
    Q -- Test --> FIX["Fix the locator /<br/>data / step"]
```

---

## 12. How to add a new test (checklist)

1. **Write the manual test case first** (ID, title, steps, expected results).
2. **Check the elements have `data-testid`s.** If not, add them in the app under `ship-app/src/` in the same pull request (pattern: `<area>-<thing>-<type>`).
3. **Add locators to the page object** (or component), **each with a comment** saying what it is.
4. **Add actions** (methods) the test needs, e.g. `fillReceiver()`. No `expect` and no data in there.
5. **Write the test** in the right `tests/<area>/` file:
   - import `test, expect` from `@fixtures/index`;
   - name it `'<ID> <title>'` and add tags (`@smoke`, `@shipments`…);
   - put the data at the top, use `test.step` for each manual step;
   - do preconditions through the API or fixtures.
6. **Run it**: `npx playwright test -g "<ID>" --project=chromium`, then with `--repeat-each=5` to make sure it is stable.
7. **Add it to the journeys table** in the README.

---

## 13. Glossary

| Word | Meaning |
|---|---|
| **Playwright** | The tool that drives the browser |
| **Spec file** | A file of tests, `*.spec.ts` |
| **Locator** | A way to find an element; it searches again every time it is used |
| **Assertion** | A check of an expected result: `expect(...)` |
| **Web-first assertion** | An assertion that keeps retrying until it passes or times out |
| **Page Object** | A class that knows where things are on one screen and what a user can do there |
| **Component** | A page object for a reusable part of a screen |
| **Fixture** | Something a test receives ready-made (page objects, a logged-in user) |
| **Factory** | A function that builds fresh test data (`buildUser()`) |
| **Hydration** | The moment the app's buttons "switch on" after the page appears |
| **Atomic test** | A test that creates everything it needs and depends on no other test |
| **Flaky test** | A test that sometimes passes and sometimes fails without any change, which is what all the rules above prevent |
| **Tag** | A label like `@smoke` used to run a group of tests |
| **Trace** | A recording of a test run you can replay step by step |
