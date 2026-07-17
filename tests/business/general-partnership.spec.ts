import { test, expect } from '@playwright/test';

/**
 * E2E: Register a General Partnership
 *
 * Flow:
 *   1. Name Request page → Select General Partnership → Submit unique name
 *   2. Capture NR number → Navigate to Examiner → Approve
 *   3. Business Registry Dashboard → Search NR → Register
 *   4. Wizard → Office address, Email, People & Roles, Review → File and Pay
 *   5. Poll for "Retrieve Business Information" → Assert BC General Partnership
 */

test('E2E: Register General Partnership', async ({ page }) => {
  test.setTimeout(15 * 60_000);

  // Unique name per run — timestamp ensures no collision
  const uniqueName = `TEST${Date.now()} GP`;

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
    natureOfBusiness: 'testing General Partnership',
    certifierName: 'VPLegalnameTest',
  };

  // ── Part 1: Submit Name Request ───────────────────────────────────────────

  await page.goto('https://test.names.bcregistry.gov.bc.ca/1999');

  await page.getByRole('button', { name: 'Action' }).click();
  await page.getByText('For businesses that do not').click();
  await page.getByText('Start a new BC-based business').click();
  await page.getByRole('textbox', { name: 'Select type of business in B.' }).click();
  await page.getByText('View all business types').click();
  await page.getByRole('button', { name: 'General Partnership' }).click();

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

  await expect(page.getByText('BC General Partnership')).toBeVisible();

  // ── Part 3: Examiner — Approve the Name Request ───────────────────────────

  await page.goto(`https://test.namex.bcregistry.gov.bc.ca/examine?nr=${nrNumber}`);
  await page.waitForLoadState('load');

  await page.getByTestId('actionExamineBtn').click();
  await page.getByTestId('quickApproveBtn').click();
  await expect(page.getByTestId('nrStatus')).toContainText('APPROVED');
  console.log(`✅  NR ${nrNumber} approved`);

  // ── Part 4: Register via Names Portal ────────────────────────────────────
  // GP NRs are not accessible through business-registry-dashboard;
  // registration is initiated from the Names Portal where the approved NR appears.

  await page.goto('https://test.names.bcregistry.gov.bc.ca/1999');
  await page.waitForLoadState('load');
  // Wait until the loading overlay is fully removed from the DOM (not just hidden —
  // the Vue fade transition keeps the element in-DOM intercepting pointer events even when opacity=0)
  await page.waitForFunction(
    "!document.querySelector('.loading-container.grayed-out')",
    { timeout: 60_000 }
  ).catch(() => {});
  await page.waitForTimeout(500);

  // Switch to the "Manage My Name Request" tab
  await page.getByText('Manage My Name Request').waitFor({ state: 'visible', timeout: 15_000 });
  // Retry the click in case overlay CSS transition is still completing
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await page.getByText('Manage My Name Request').click({ timeout: 5_000 });
      break;
    } catch {
      await page.waitForTimeout(1_000);
    }
  }
  await page.waitForTimeout(1_000);

  // If the search form is visible, fill it; otherwise the NR card is already shown
  const nrField = page.getByRole('textbox', { name: 'NR Number' });
  const formVisible = await nrField.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true).catch(() => false);
  if (formVisible) {
    await nrField.fill(`NR ${nrNumber}`);
    await page.getByRole('textbox', { name: "Applicant's Notification Email" }).fill(DATA.email);
    await page.getByRole('button', { name: 'Retrieve Name Request' }).click();
  }

  // NR card appears — scroll into view then click "Register Your Business"
  const registerBizBtn = page.getByRole('button', { name: 'Register Your Business' });
  await registerBizBtn.waitFor({ state: 'attached', timeout: 15_000 });
  await registerBizBtn.scrollIntoViewIfNeeded();
  await registerBizBtn.click();

  // Business dashboard loads — click "Register using this NR" to open the filing wizard
  await page.getByRole('button', { name: 'Register using this NR' }).waitFor({ state: 'visible', timeout: 20_000 });
  await page.getByRole('button', { name: 'Register using this NR' }).click();

  // Dismiss any survey modal
  try {
    await page.getByRole('button', { name: 'Not Right Now' }).waitFor({ state: 'visible', timeout: 8_000 });
    await page.getByRole('button', { name: 'Not Right Now' }).click();
  } catch { /* modal not present */ }

  // Office address — pressSequentially triggers PCA autocomplete events
  await page.locator('#street-address-1').waitFor({ state: 'visible', timeout: 20_000 });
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

  // Nature of Business via NAICS search (part of Define Your Business step)
  await page.locator('#step-1-btn').click();
  await page.locator('.v-input--selection-controls__ripple').first().click();
  await page.getByRole('textbox', { name: 'Keywords or Six-Digit NAICS' }).waitFor({ state: 'visible', timeout: 10_000 });
  await page.getByRole('textbox', { name: 'Keywords or Six-Digit NAICS' }).fill('Testing');
  await page.locator('#nob-search-btn').click();
  await page.getByRole('button', { name: 'Select' }).first().waitFor({ state: 'visible', timeout: 10_000 });
  await page.getByRole('button', { name: 'Select' }).first().click();

  // Dismiss chat messenger widget
  try {
    await page.locator('iframe[name="MessengerFrame"]').contentFrame()
      .getByRole('button', { name: 'Close' }).click({ timeout: 5_000 });
  } catch { /* widget not present */ }

  // People and Roles — Partner 1 (Completing Party)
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
  await page.waitForTimeout(1_500);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Done' }).waitFor({ state: 'hidden', timeout: 20_000 });

  // Partner 2 — form appears directly after "Add a Person" (no Continue button in GP wizard)
  await page.getByRole('button', { name: 'Add a Person' }).waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByRole('button', { name: 'Add a Person' }).click();
  await page.getByRole('textbox', { name: 'First Name' }).waitFor({ state: 'visible', timeout: 10_000 });
  await page.getByRole('textbox', { name: 'First Name' }).fill(DATA.firstName);
  await page.getByRole('textbox', { name: 'First Name' }).press('Tab');
  await page.getByRole('textbox', { name: 'Middle Name (Optional)' }).press('Tab');
  await page.getByRole('textbox', { name: 'Last Name' }).fill(DATA.lastName);
  await page.getByRole('textbox', { name: 'Email Address' }).fill(DATA.email);
  await page.locator('#street-address-7').pressSequentially(DATA.regAddressPartial, { delay: 80 });
  await page.locator(`.pcaitem[title="${DATA.regAddressSuggestion}"]`).waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator(`.pcaitem[title="${DATA.regAddressSuggestion}"]`).click();
  await page.locator('.v-form > div > .v-input.inherit-checkbox > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  await page.waitForTimeout(1_500);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Done' }).waitFor({ state: 'hidden', timeout: 20_000 });

  // Partner 3
  await page.getByRole('button', { name: 'Add a Person' }).waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByRole('button', { name: 'Add a Person' }).click();
  await page.getByRole('textbox', { name: 'First Name' }).waitFor({ state: 'visible', timeout: 10_000 });
  await page.getByRole('textbox', { name: 'First Name' }).fill(DATA.firstName);
  await page.getByRole('textbox', { name: 'First Name' }).press('Tab');
  await page.getByRole('textbox', { name: 'Middle Name (Optional)' }).press('Tab');
  await page.getByRole('textbox', { name: 'Last Name' }).fill(DATA.lastName);
  await page.getByRole('textbox', { name: 'Email Address' }).fill(DATA.email);
  await page.locator('#street-address-11').pressSequentially(DATA.regAddressPartial, { delay: 80 });
  await page.locator(`.pcaitem[title="${DATA.regAddressSuggestion}"]`).waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator(`.pcaitem[title="${DATA.regAddressSuggestion}"]`).click();
  await page.locator('.v-form > div > .v-input.inherit-checkbox > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  await page.waitForTimeout(1_500);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Done' }).waitFor({ state: 'hidden', timeout: 20_000 });

  // Review and Confirm
  await page.getByRole('link', { name: 'Review and Confirm' }).click();
  await page.getByRole('textbox', { name: 'Legal name of authorized' }).waitFor({ state: 'visible', timeout: 15_000 });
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
  await expect(page.locator('#bcros-business-details')).toContainText('BC General Partnership');
});
