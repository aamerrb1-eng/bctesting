import { test, expect } from '@playwright/test';

/**
 * E2E: Register a "Doing Business As" (DBA) Name
 *
 * Flow:
 *   1. Name Request page → Select "Doing Business As" name (DBA) → Submit unique name
 *   2. Capture NR number → Navigate to Examiner → Approve
 *   3. Business Registry Dashboard → Search NR → Register
 *   4. Wizard → Office address, Email, People & Roles, Review → File and Pay
 *   5. Poll for "Retrieve Business Information" → Assert BC DBA
 */

test('E2E: Register DBA (Doing Business As)', async ({ page }) => {
  test.setTimeout(15 * 60_000);

  // Unique name per run — timestamp ensures no collision
  const uniqueName = `TEST${Date.now()} DBA`;

  const DATA = {
    businessName: uniqueName,
    firstName: 'Vishnu',
    lastName: 'Reddy',
    // Name Request address
    nrAddressPartial: '7861 welsley drive',
    nrAddressSuggestion: 'Welsley Dr, Burnaby, BC, V5E 3X4',
    // Registration wizard address
    regAddressPartial: '7861 wels',
    regAddressSuggestion: '7861 Welsley Dr',
    email: 'vvr@gmail.com',
    phone: '7871231111',
    natureOfBusiness: 'testing DBA',
    certifierName: 'VPLegalnameTest',
  };

  // ── Part 1: Submit Name Request ───────────────────────────────────────────

  await page.goto('https://test.names.bcregistry.gov.bc.ca/1999');

  await page.getByRole('button', { name: 'Action' }).click();
  await page.getByText('For businesses that do not').click();
  await page.getByText('Start a new BC-based business').click();
  await page.getByRole('textbox', { name: 'Select type of business in B.' }).click();
  await page.getByText('View all business types').click();
  await page.getByRole('button', { name: /Doing Business As/ }).click();

  await page.getByRole('textbox', { name: 'Enter a name to request' }).click();
  await page.getByRole('textbox', { name: 'Enter a name to request' }).fill(DATA.businessName);
  await page.getByRole('button', { name: 'Submit this Name without' }).click();

  // Wait for Submission Details section
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('textbox', { name: 'First Name First Name' }).waitFor({ state: 'visible', timeout: 30_000 });

  // Contact info
  await page.locator('div').filter({ hasText: /^First Name$/ }).nth(3).click();
  await page.getByRole('textbox', { name: 'First Name First Name' }).fill(DATA.firstName);
  await page.getByRole('textbox', { name: 'First Name First Name' }).press('Tab');
  await page.getByRole('textbox', { name: 'Middle Name (Optional) Middle' }).press('Tab');
  await page.getByRole('textbox', { name: 'Last Name Last Name' }).fill(DATA.lastName);
  await page.getByRole('textbox', { name: 'Street Address', exact: true }).click();
  await page.getByRole('textbox', { name: 'Street Address', exact: true }).fill(DATA.nrAddressPartial);
  await page.getByRole('link', { name: DATA.nrAddressSuggestion }).click();

  // Dismiss chat widget if overlapping the Continue button
  try {
    await page.locator('.Engage-iconButton[aria-label="Close"]').click({ timeout: 5_000 });
    await page.waitForTimeout(500);
  } catch { /* widget not present */ }

  // Wait for Additional Details section
  await page.locator('button:has(span.applicant-continue-btn)').click();
  await page.getByRole('textbox', { name: 'Email Address (for' }).waitFor({ state: 'visible', timeout: 30_000 });

  // Additional details
  await page.getByRole('textbox', { name: 'Email Address (for' }).fill(DATA.email);
  await page.getByRole('textbox', { name: 'Phone Number' }).fill(DATA.phone);
  await page.getByRole('textbox', { name: 'Nature of Business' }).fill(DATA.natureOfBusiness);
  await page.getByRole('button', { name: 'Review and Confirm' }).last().click();

  // A "Confirm Name Request" modal appears — dismiss chat widget then continue
  try {
    await page.locator('.Engage-iconButton[aria-label="Close"]').click({ timeout: 3_000 });
  } catch { /* not present */ }

  await page.getByRole('button').filter({ hasText: /Continue to/ }).waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByRole('button').filter({ hasText: /Continue to/ }).click();
  await page.getByText('No Fee').waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByText('No Fee').click();
  await page.getByRole('button', { name: 'Submit Name Request' }).click();

  // ── Part 2: Capture NR Number ─────────────────────────────────────────────

  const nrLocator = page.locator('span').filter({ hasText: /^NR \d+$/ });
  await nrLocator.waitFor({ state: 'visible', timeout: 30_000 });
  const nrText = await nrLocator.textContent();
  const nrNumber = nrText?.replace('NR ', '').trim() ?? '';

  expect(nrNumber, 'NR number was not captured').toMatch(/^\d+$/);
  console.log(`✅  Name Request submitted — NR Number: NR ${nrNumber}`);

  await expect(page.getByText('BC "Doing Business As" name (DBA)')).toBeVisible();

  // ── Part 3: Examiner — Approve the Name Request ───────────────────────────

  await page.goto(`https://test.namex.bcregistry.gov.bc.ca/examine?nr=${nrNumber}`);
  await page.waitForLoadState('load');

  await page.getByTestId('actionExamineBtn').click();
  await page.getByTestId('quickApproveBtn').click();
  await expect(page.getByTestId('nrStatus')).toContainText('APPROVED');
  console.log(`✅  NR ${nrNumber} approved`);

  // ── Part 4: Register via Business Registry Dashboard ─────────────────────

  // Brief pause — NR approval can take a few seconds to propagate to the dashboard
  await page.waitForTimeout(5_000);

  // Retry loop: reload and re-search if the NR option is not yet visible in the dropdown
  const DASHBOARD_URL = 'https://test.business-registry-dashboard.bcregistry.gov.bc.ca/account/1999';
  const MAX_RETRIES = 5;
  let nrFound = false;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    await page.goto(DASHBOARD_URL);
    await page.waitForLoadState('load');

    await page.getByRole('radio', { name: 'Name Request' }).check();

    const searchCombobox = page.getByRole('combobox', { name: 'Start typing to search by' });
    await searchCombobox.waitFor({ state: 'visible', timeout: 15_000 });
    await searchCombobox.click();
    await searchCombobox.pressSequentially(`NR ${nrNumber}`, { delay: 80 });

    const nrOption = page.getByRole('option').filter({ hasText: new RegExp(`NR ${nrNumber}`) });
    try {
      await nrOption.waitFor({ state: 'visible', timeout: 8_000 });
      await nrOption.click();
      nrFound = true;
      break;
    } catch {
      console.log(`⏳  Attempt ${attempt}/${MAX_RETRIES}: NR ${nrNumber} not yet available, retrying in 5s…`);
      if (attempt < MAX_RETRIES) await page.waitForTimeout(5_000);
    }
  }

  if (!nrFound) throw new Error(`NR ${nrNumber} was not found on the dashboard after ${MAX_RETRIES} attempts`);

  await page.waitForTimeout(1_500);

  // Register Now — scoped to the row containing our NR number to avoid ambiguity
  const nrRow = page.getByRole('row').filter({ hasText: nrNumber });
  await nrRow.getByRole('button', { name: 'Register Now' }).waitFor({ state: 'visible', timeout: 15_000 });
  await nrRow.getByRole('button', { name: 'Register Now' }).click();
  await page.getByRole('button', { name: 'Register using this NR' }).waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByRole('button', { name: 'Register using this NR' }).click();

  // Business info — home jurisdiction checkbox
  await page.locator('.v-input--selection-controls__ripple').first().click();

  // Nature of business
  await page.getByRole('textbox', { name: 'Keywords or Six-Digit NAICS' }).fill('Testing');
  await page.locator('#nob-search-btn').click();
  await page.getByRole('button', { name: 'Select' }).first().click();

  // Office address — pressSequentially triggers PCA autocomplete events
  await page.locator('#street-address-1').click();
  await page.locator('#street-address-1').pressSequentially(DATA.regAddressPartial, { delay: 80 });
  await page.locator(`.pcaitem[title="${DATA.regAddressSuggestion}"]`).waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator(`.pcaitem[title="${DATA.regAddressSuggestion}"]`).click();
  await page.locator('.v-input.inherit-checkbox > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();

  // Email
  await page.getByRole('textbox', { name: 'Email Address', exact: true }).fill(DATA.email);
  await page.getByRole('textbox', { name: 'Confirm Email Address' }).fill(DATA.email);

  // Start date — today
  const today = new Date().getDate().toString();
  await page.getByRole('textbox', { name: 'Start Date' }).click();
  await page.getByRole('button', { name: today, exact: true }).click();
  await page.getByRole('button', { name: 'OK' }).click();

  // Dismiss chat messenger widget (appears inside an iframe on this page)
  try {
    await page.locator('iframe[name="MessengerFrame"]').contentFrame()
      .getByRole('button', { name: 'Close' }).click({ timeout: 5_000 });
  } catch { /* widget not present */ }

  // People and Roles — Proprietor
  await page.getByRole('link', { name: 'Add People and Roles' }).click();
  await page.getByRole('button', { name: 'Start by Adding the' }).click();
  await page.getByRole('textbox', { name: 'First Name' }).fill(DATA.firstName);
  await page.getByRole('textbox', { name: 'First Name' }).press('Tab');
  await page.getByRole('textbox', { name: 'Middle Name (Optional)' }).press('Tab');
  await page.getByRole('textbox', { name: 'Last Name' }).fill(DATA.lastName);
  await page.getByRole('textbox', { name: 'Email Address' }).fill(DATA.email);
  await page.getByRole('textbox', { name: 'Street Address', exact: true }).first().pressSequentially(DATA.regAddressPartial, { delay: 80 });
  await page.locator(`.pcaitem[title="${DATA.regAddressSuggestion}"]`).waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator(`.pcaitem[title="${DATA.regAddressSuggestion}"]`).click();
  await page.waitForTimeout(1_500); // wait for PCA to propagate city/province/postal to Vue model
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Done' }).waitFor({ state: 'hidden', timeout: 20_000 });

  // Add Completing Party — wait for button to appear after Proprietor form closes
  await page.getByRole('button', { name: 'Add a Person' }).waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByRole('button', { name: 'Add a Person' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('textbox', { name: 'First Name' }).fill(DATA.firstName);
  await page.getByRole('textbox', { name: 'First Name' }).press('Tab');
  await page.getByRole('textbox', { name: 'Middle Name (Optional)' }).press('Tab');
  await page.getByRole('textbox', { name: 'Last Name' }).fill(DATA.lastName);
  await page.getByRole('textbox', { name: 'Email Address' }).fill(DATA.email);
  await page.locator('#street-address-7').pressSequentially(DATA.regAddressPartial, { delay: 80 });
  await page.locator(`.pcaitem[title="${DATA.regAddressSuggestion}"]`).waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator(`.pcaitem[title="${DATA.regAddressSuggestion}"]`).click();
  await page.locator('.v-form > div > .v-input.inherit-checkbox > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Done' }).waitFor({ state: 'hidden', timeout: 10_000 });

  // Review and Confirm
  await page.getByRole('link', { name: 'Review and Confirm' }).click();
  await page.getByRole('textbox', { name: 'Legal name of authorized' }).fill(DATA.certifierName);
  await page.locator('.v-input.mt-0.pa-5 > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  await page.locator('div:nth-child(5) > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();

  // File and Pay → redirects to Business Dashboard
  await page.getByRole('button', { name: 'File and Pay' }).click();
  await page.waitForURL(/business-dashboard\.bcregistry\.gov\.bc\.ca/, { timeout: 60_000 });
  await page.waitForLoadState('load');

  // ── Part 5: Poll for "Retrieve Business Information" ─────────────────────

  const pollIntervalMs = 45_000;
  const maxAttempts = 10;
  let registrationComplete = false;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await page.reload();
    await page.waitForLoadState('load');
    console.log(`🔄  Attempt ${attempt}/${maxAttempts} — URL: ${page.url()}`);

    const found = await page.getByRole('button', { name: 'Retrieve Business Information' })
      .waitFor({ state: 'visible', timeout: 10_000 })
      .then(() => true)
      .catch(() => false);

    if (found) {
      registrationComplete = true;
      console.log(`✅  "Retrieve Business Information" found on attempt ${attempt}`);
      break;
    }

    console.log(`⏳  Not yet visible — waiting ${pollIntervalMs / 1000}s before retry…`);
    if (attempt < maxAttempts) {
      await page.waitForTimeout(pollIntervalMs);
    }
  }

  expect(registrationComplete, '❌  "Retrieve Business Information" not found after polling').toBe(true);

  await page.getByRole('button', { name: 'Retrieve Business Information' }).click();
  await expect(page.locator('#bcros-business-details')).toContainText('BC Sole Proprietorship');
});
