import { test, expect } from '@playwright/test';

/**
 * E2E: Register a Limited Liability Partnership
 *
 * Flow:
 *   1. Name Request page → Select Limited Liability Partnership → Submit unique name
 *   2. Capture NR number → Navigate to Examiner → Approve
 *   3. Business Registry Dashboard → Search NR → Assert "Download Form" is available
 */

test('E2E: Register Limited Liability Partnership', async ({ page }) => {
  test.setTimeout(15 * 60_000);

  // LLP names must NOT include the "LLP" designation — that is selected separately
  const uniqueName = `TEST${Date.now()}`;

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
    natureOfBusiness: 'testing Limited Liability Partnership',
    certifierName: 'VPLegalnameTest',
  };

  // ── Part 1: Submit Name Request ───────────────────────────────────────────

  await page.goto('https://test.names.bcregistry.gov.bc.ca/1999');

  await page.getByRole('button', { name: 'Action' }).click();
  await page.getByText('For businesses that do not').click();
  await page.getByText('Start a new BC-based business').click();
  await page.getByRole('textbox', { name: 'Select type of business in B.' }).click();
  await page.getByText('View all business types').click();
  // Dismiss chat widget that may overlap the business type list
  try {
    await page.locator('iframe').contentFrame().getByRole('button', { name: 'Close' }).click({ timeout: 3_000 });
  } catch { /* widget not present */ }
  try {
    await page.locator('.Engage-iconButton[aria-label="Close"]').click({ timeout: 3_000 });
  } catch { /* widget not present */ }
  await page.getByRole('button', { name: 'Limited Liability Partnership' }).click();

  await page.getByRole('textbox', { name: 'Enter a name to request' }).click();
  await page.getByRole('textbox', { name: 'Enter a name to request' }).fill(DATA.businessName);
  // LLP requires selecting the designation separately from the name field
  await page.getByRole('textbox', { name: 'Select a Designation' }).click();
  await page.getByText('LIMITED LIABILITY PARTNERSHIP', { exact: true }).click();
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

  await expect(page.getByText('BC Limited Liability Partnership')).toBeVisible();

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

  // LLP registration is done via a downloadable form — assert "Download Form" is available
  const nrRow = page.getByRole('row').filter({ hasText: nrNumber });
  const downloadFormBtn = nrRow.getByRole('button', { name: 'Download Form' });
  await downloadFormBtn.waitFor({ state: 'visible', timeout: 15_000 });
  await expect(downloadFormBtn).toBeEnabled();
  console.log('✅  LLP "Download Form" button is visible and enabled');
});
