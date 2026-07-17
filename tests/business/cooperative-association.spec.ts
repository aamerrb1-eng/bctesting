import { test, expect } from '@playwright/test';
import path from 'path';

/**
 * E2E: Register a Cooperative Association
 *
 * Flow:
 *   1. Name Request page → Select Cooperative Association → Submit name for review
 *   2. Capture NR number → Navigate to Examiner → Approve
 *   3. Business Registry Dashboard → Search NR → Register Now → Incorporate using this NR
 *   4. Wizard → Cooperative type, Office address, Email/Phone,
 *               Completing Party + 2 First Directors,
 *               Upload Rules & Memorandum, Review → File and Pay
 *   5. Assert BC Cooperative Association Incorporation Application
 */

// Place any PDF at tests/fixtures/test-document.pdf — used for Rules and Memorandum uploads
const FIXTURE_PDF = path.join(__dirname, '../fixtures/test-document.pdf');

test('E2E: Register Cooperative Association', async ({ page }) => {
  test.setTimeout(15 * 60_000);

  // Cooperative names must include (but not start with) COOPERATIVE/CO-OP/etc.
  const uniqueName = `TEST${Date.now()} COOPERATIVE`;

  const DATA = {
    businessName: uniqueName,
    firstName: 'Vishnu',
    lastName: 'Reddy',
    // Name Request address
    nrAddressPartial: '7861 welsley drive',
    nrAddressSuggestion: 'Welsley Dr, Burnaby, BC, V5E 3X4',
    // Registration wizard address
    regAddressPartial: '7861 wels',
    email: 'vvr@gmail.com',
    phone: '7871231111',
    natureOfBusiness: 'testing Cooperative Association',
    certifierName: 'VPLegalnameTest',
  };

  // ── Part 1: Submit Name Request ───────────────────────────────────────────

  await page.goto('https://test.names.bcregistry.gov.bc.ca/1999');

  await page.getByRole('button', { name: 'Action' }).click();
  await page.getByText('For businesses that do not').click();
  await page.getByText('Start a new BC-based business').click();
  await page.getByRole('textbox', { name: 'Select type of business in B.' }).click();
  await page.getByText('View all business types').click();
  await page.getByRole('button', { name: 'Cooperative Association' }).click();

  await page.getByRole('textbox', { name: 'Enter a name to request' }).click();
  await page.getByRole('textbox', { name: 'Enter a name to request' }).fill(DATA.businessName);
  // Cooperative Association requires a name check before submission
  await page.getByRole('button', { name: 'Check this Name' }).click();
  await page.getByRole('tab', { name: 'Similar Name Check OK' }).waitFor({ state: 'visible', timeout: 45_000 });
  await page.getByRole('button', { name: 'Submit this Name for Review' }).click();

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

  await expect(page.getByText('BC Cooperative Association')).toBeVisible();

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

  // Register Now — scoped to the row containing our NR number
  const nrRow = page.getByRole('row').filter({ hasText: nrNumber });
  await nrRow.getByRole('button', { name: 'Register Now' }).waitFor({ state: 'visible', timeout: 15_000 });
  await nrRow.getByRole('button', { name: 'Register Now' }).click();

  // Business dashboard loads — click "Incorporate using this NR"
  await page.getByRole('button', { name: 'Incorporate using this NR' }).waitFor({ state: 'visible', timeout: 20_000 });
  await page.getByRole('button', { name: 'Incorporate using this NR' }).click();

  // ── Part 5: Incorporation Wizard ──────────────────────────────────────────

  // Survey modal ("Tell Us About Your Experience Today") — dismiss with "Not Right Now"
  try {
    await page.getByRole('button', { name: 'Not Right Now' }).waitFor({ state: 'visible', timeout: 8_000 });
    await page.getByRole('button', { name: 'Not Right Now' }).click();
  } catch { /* survey not present */ }

  // Wait for wizard to be ready
  await page.getByRole('textbox', { name: 'Cooperative Association Type' }).waitFor({ state: 'visible', timeout: 30_000 });

  // Section 2: Cooperative Association Type → Community Service Cooperative
  await page.getByRole('textbox', { name: 'Cooperative Association Type' }).click();
  await page.getByText('Community Service Cooperative', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
  await page.getByText('Community Service Cooperative', { exact: true }).click();

  // Section 3: Registered Office Address — clear then pressSequentially to trigger PCA autocomplete
  await page.locator('#street-address-3').waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('#street-address-3').click({ clickCount: 3 });
  await page.locator('#street-address-3').pressSequentially(DATA.nrAddressPartial, { delay: 80 });
  await page.getByText('Welsley DrBurnaby, BC, V5E 3X4').waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByText('Welsley DrBurnaby, BC, V5E 3X4').click();
  // Copy delivery address to mailing address
  await page.locator('.v-input--selection-controls__ripple').first().click();

  // Email and phone
  await page.getByRole('textbox', { name: 'Email Address', exact: true }).fill(DATA.email);
  await page.getByRole('textbox', { name: 'Confirm Email Address' }).fill(DATA.email);
  await page.getByRole('textbox', { name: 'Phone Number (Optional)' }).fill(DATA.phone);

  // ── People & Roles ────────────────────────────────────────────────────────

  await page.getByRole('link', { name: 'Add People and Roles' }).click();

  // Completing Party — also assigned as Director to satisfy "at least three" requirement
  await page.getByRole('button', { name: 'Start by Adding the' }).click();
  await page.getByRole('textbox', { name: 'First Name' }).waitFor({ state: 'visible', timeout: 10_000 });
  await page.getByRole('textbox', { name: 'First Name' }).dblclick();
  await page.getByRole('textbox', { name: 'First Name' }).fill(DATA.firstName);
  await page.getByRole('textbox', { name: 'Last Name' }).click();
  await page.getByRole('textbox', { name: 'Last Name' }).press('ControlOrMeta+a');
  await page.getByRole('textbox', { name: 'Last Name' }).fill(DATA.lastName);
  await page.getByRole('checkbox', { name: 'Director' }).check({ force: true });
  const cpStreet = page.locator('input[id^="street-address-"]:visible').last();
  await cpStreet.waitFor({ state: 'visible', timeout: 15_000 });
  await cpStreet.click({ clickCount: 3 });
  await cpStreet.pressSequentially(DATA.regAddressPartial, { delay: 80 });
  await page.getByText('Welsley DrBurnaby, BC, V5E 3X4').waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByText('Welsley DrBurnaby, BC, V5E 3X4').click();
  await page.waitForTimeout(1_000);
  await page.locator('.v-form > div > .v-input.inherit-checkbox > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Done' }).waitFor({ state: 'hidden', timeout: 20_000 });

  // Director 2 — Mailing Address (standard form) is first; Delivery section follows.
  // The "Delivery Address same as Mailing Address" checkbox starts UNCHECKED — fill Mailing then check it.
  // Both address sections have the same label names, so .first() targets Mailing fields.
  await page.getByRole('button', { name: 'Add a Person' }).waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByRole('button', { name: 'Add a Person' }).click();
  const dir2Form = page.locator('#add-edit-org-person');
  await dir2Form.getByRole('textbox', { name: 'First Name' }).waitFor({ state: 'visible', timeout: 10_000 });
  await dir2Form.getByRole('textbox', { name: 'First Name' }).click({ clickCount: 3 });
  await dir2Form.getByRole('textbox', { name: 'First Name' }).fill(DATA.firstName);
  await dir2Form.getByRole('textbox', { name: 'Middle Name (Optional)' }).press('Tab');
  await dir2Form.getByRole('textbox', { name: 'Last Name' }).click({ clickCount: 3 });
  await dir2Form.getByRole('textbox', { name: 'Last Name' }).fill(DATA.lastName);
  await page.getByRole('checkbox', { name: 'Director' }).check({ force: true });
  await dir2Form.getByLabel('Street Address', { exact: true }).first().click({ clickCount: 3 });
  await dir2Form.getByLabel('Street Address', { exact: true }).first().fill('7861 Welsley Dr');
  await dir2Form.getByLabel('City').first().click({ clickCount: 3 });
  await dir2Form.getByLabel('City').first().fill('Burnaby');
  await dir2Form.getByRole('button', { name: 'Province' }).first().click();
  await page.getByRole('option', { name: 'British Columbia' }).click();
  await dir2Form.getByLabel('Postal Code').first().click({ clickCount: 3 });
  await dir2Form.getByLabel('Postal Code').first().fill('V5E 3X4');
  await dir2Form.getByRole('checkbox', { name: 'Delivery Address same as Mailing Address' }).check({ force: true });
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Done' }).waitFor({ state: 'hidden', timeout: 20_000 });

  // Director 3 — same as Director 2
  await page.getByRole('button', { name: 'Add a Person' }).waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByRole('button', { name: 'Add a Person' }).click();
  const dir3Form = page.locator('#add-edit-org-person');
  await dir3Form.getByRole('textbox', { name: 'First Name' }).waitFor({ state: 'visible', timeout: 10_000 });
  await dir3Form.getByRole('textbox', { name: 'First Name' }).click({ clickCount: 3 });
  await dir3Form.getByRole('textbox', { name: 'First Name' }).fill(DATA.firstName);
  await dir3Form.getByRole('textbox', { name: 'Middle Name (Optional)' }).press('Tab');
  await dir3Form.getByRole('textbox', { name: 'Last Name' }).click({ clickCount: 3 });
  await dir3Form.getByRole('textbox', { name: 'Last Name' }).fill(DATA.lastName);
  await page.getByRole('checkbox', { name: 'Director' }).check({ force: true });
  await dir3Form.getByLabel('Street Address', { exact: true }).first().click({ clickCount: 3 });
  await dir3Form.getByLabel('Street Address', { exact: true }).first().fill('7861 Welsley Dr');
  await dir3Form.getByLabel('City').first().click({ clickCount: 3 });
  await dir3Form.getByLabel('City').first().fill('Burnaby');
  await dir3Form.getByRole('button', { name: 'Province' }).first().click();
  await page.getByRole('option', { name: 'British Columbia' }).click();
  await dir3Form.getByLabel('Postal Code').first().click({ clickCount: 3 });
  await dir3Form.getByLabel('Postal Code').first().fill('V5E 3X4');
  await dir3Form.getByRole('checkbox', { name: 'Delivery Address same as Mailing Address' }).check({ force: true });
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Done' }).waitFor({ state: 'hidden', timeout: 20_000 });

  // ── Upload Rules ──────────────────────────────────────────────────────────

  await page.getByRole('link', { name: 'Upload Rules' }).click();
  await page.locator('.v-input.chk-rules > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  await page.getByRole('button', { name: 'Select a file to upload Select a file to upload' }).setInputFiles(FIXTURE_PDF);
  // Wait for upload to register before navigating away
  await page.waitForTimeout(2_000);

  // ── Upload Memorandum ─────────────────────────────────────────────────────

  await page.getByRole('link', { name: 'Upload Memorandum' }).click();
  await page.locator('.v-input.chk-memorandum > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  await page.getByRole('button', { name: 'Choose File' }).setInputFiles(FIXTURE_PDF);
  // Wait for upload to register before navigating away
  await page.waitForTimeout(2_000);

  // ── Review and Confirm ────────────────────────────────────────────────────

  await page.getByRole('link', { name: 'Review and Confirm' }).click();
  await page.getByRole('textbox', { name: 'Legal name of authorized' }).waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByRole('textbox', { name: 'Legal name of authorized' }).fill(DATA.certifierName);
  // Wait for Vue to update the checkbox label with the certifier name
  await page.waitForTimeout(500);
  // Use keyboard Space press — bypasses Vuetify ripple overlay entirely
  await page.getByRole('checkbox', { name: /certifies/ }).press('Space');
  // Staff Payment — explicitly select "No Fee" via keyboard
  await page.getByRole('radio', { name: 'No Fee' }).press('Space');

  // File and Pay — may redirect same tab or open a new tab; listen for either.
  const newPagePromise = page.context().waitForEvent('page', { timeout: 10_000 }).catch(() => null);
  await page.getByRole('button', { name: 'File and Pay' }).click();
  const newPage = await newPagePromise;
  const activePage = newPage ?? page;
  await activePage.waitForLoadState('load', { timeout: 90_000 });

  // ── Part 6: Assert completion ─────────────────────────────────────────────

  // Confirm we landed on the business dashboard
  await expect(activePage.locator('#bcros-business-details')).toContainText('BC Cooperative Association Incorporation Application', { timeout: 30_000 });

  // Poll with page reload until filing is processed.
  // "Download All" = filing submitted/pending, "Retrieve Business Information" = fully incorporated.
  // Either button confirms successful submission — record found state before any clicks.
  let filingConfirmed = false;
  const MAX_POLLS = 10;
  for (let i = 1; i <= MAX_POLLS; i++) {
    const hasDownloadAll = await activePage.getByRole('button', { name: 'Download All' }).isVisible();
    const hasRetrieve = await activePage.getByRole('button', { name: 'Retrieve Business Information' }).isVisible();
    if (hasDownloadAll || hasRetrieve) {
      filingConfirmed = true;
      break;
    }
    console.log(`⏳  Attempt ${i}/${MAX_POLLS}: filing still processing, refreshing in 5s…`);
    await activePage.waitForTimeout(5_000);
    await activePage.reload();
    await activePage.waitForLoadState('load');
  }
  expect(filingConfirmed, 'Filing did not reach a confirmed state after polling').toBeTruthy();
  console.log('✅  Cooperative Association incorporated successfully');
});
