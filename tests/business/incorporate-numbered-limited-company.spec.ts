import { test, expect } from '@playwright/test';
import { IncorporationPage } from '../../pages/IncorporationPage';

/**
 * E2E: Incorporate a Numbered Limited Company
 *
 * Flow (same wizard as Benefit Company, Limited Company selected):
 *   Staff Dashboard → My Staff Business Registry
 *   → Get Started → Limited Company → Numbered Company
 *   → Incorporate Now → wizard
 *   → Office Address → Email → People & Roles
 *   → Share Structure → Agreement → Review → File and Pay
 *   → Poll for "Incorporation Complete" → Retrieve Business Information
 *   → Assert B.C. LIMITED COMPANY heading
 */

const DATA = {
  addressPartial: '7861 welsley drive',
  addressSuggestion: '7861 Welsley Dr',
  email: 'vvr@gmail.com',
  shareClassName: 'share1',
  maxShares: '1234',
  parValue: '1',
  certifierName: 'vtt',
};

test('E2E: Incorporate Numbered Limited Company', async ({ page }) => {
  test.setTimeout(15 * 60_000); // 15 min — wizard (~3 min) + polling for Incorporation Complete (up to ~8 min)
  const inc = new IncorporationPage(page);

  // 1. Staff Dashboard
  await inc.gotoStaffDashboard();
  await inc.assertOnStaffDashboard();

  // 2. Start incorporation
  await inc.clickMyStaffBusinessRegistry();
  await inc.clickGetStartedBCBased();
  await inc.selectIncorporationOrRegistration();

  // 3. Business type — Limited Company
  await inc.selectLimitedCompany();
  await inc.selectNumberedCompany();
  await inc.clickIncorporateNow();
  await inc.clickIncorporateNumberedCompany();
  await inc.dismissSurveyModal();

  // 4. Registered Office address
  await inc.fillRegisteredOfficeAddress(DATA.addressPartial, DATA.addressSuggestion);
  await inc.assertAddressFilledCorrectly();
  await inc.checkSameAsMailingAddress();

  // 5. Email
  await inc.fillEmail(DATA.email);
  await inc.assertEmailFilledCorrectly(DATA.email);

  // 6. People and Roles
  await inc.clickAddPeopleAndRoles();
  await inc.clickStartByAddingTheIncorporator();
  await inc.selectDirectorRole();
  await inc.selectCompletingPartyRole();
  await inc.checkSamePersonAsAbove();
  await inc.clickDone();

  // 7. Share Structure
  await inc.clickCreateShareStructure();
  await inc.clickAddShareClass();
  await inc.fillShareClass(DATA.shareClassName, DATA.maxShares, DATA.parValue);
  await inc.assertShareClassVisible(DATA.shareClassName);

  // 8. Incorporation Agreement
  await inc.clickIncorporationAgreement();
  await inc.selectAgreementType();

  // 9. Review and Confirm
  await inc.clickReviewAndConfirm();
  await inc.fillCertifierName(DATA.certifierName);
  await expect(
    page.getByRole('textbox', { name: 'Legal name of authorized' })
  ).toHaveValue(DATA.certifierName);
  await inc.checkCertifyCheckbox();
  await inc.assertNoFeeSelected();
  await inc.selectNoFeePayment();
  await inc.assertFileAndPayButtonEnabled();

  // 10. File and Pay → redirects to Business Dashboard
  await inc.clickFileAndPay();
  await inc.assertBusinessDashboardLoaded();

  // 11. Poll for "Incorporation Complete" — backend processing can take up to 8 min.
  //     Reload every 45 s, up to 10 attempts (~7 min 30 s total).
  const pollIntervalMs = 45_000;
  const maxAttempts = 10;
  let incorporationComplete = false;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await page.reload();
    await page.waitForLoadState('load');

    console.log(`🔄  Attempt ${attempt}/${maxAttempts} — URL: ${page.url()}`);

    const found = await page.getByText('Incorporation Complete')
      .waitFor({ state: 'visible', timeout: 10_000 })
      .then(() => true)
      .catch(() => false);

    if (found) {
      incorporationComplete = true;
      console.log(`✅  "Incorporation Complete" found on attempt ${attempt}`);
      break;
    }

    console.log(`⏳  Not yet visible — waiting ${pollIntervalMs / 1000}s before retry…`);
    if (attempt < maxAttempts) {
      await page.waitForTimeout(pollIntervalMs);
    }
  }

  expect(incorporationComplete, '❌  "Incorporation Complete" not found after polling').toBe(true);

  // 12. Retrieve Business Information
  await inc.clickRetrieveBusinessInformation();
  await expect(page.getByRole('heading')).toContainText('B.C. LTD.');
});

test('Validation — Email mismatch and People & Roles required field errors', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  const inc = new IncorporationPage(page);

  // Navigate to the incorporation wizard
  await inc.gotoStaffDashboard();
  await inc.assertOnStaffDashboard();
  await inc.clickMyStaffBusinessRegistry();
  await inc.clickGetStartedBCBased();
  await inc.selectIncorporationOrRegistration();
  await inc.selectLimitedCompany();
  await inc.selectNumberedCompany();
  await inc.clickIncorporateNow();
  await inc.clickIncorporateNumberedCompany();
  await inc.dismissSurveyModal();

  await inc.fillRegisteredOfficeAddress(DATA.addressPartial, DATA.addressSuggestion);
  await inc.checkSameAsMailingAddress();

  // ── Section 1: Email mismatch validation ──────────────────────────────────
  await page.getByRole('textbox', { name: 'Email Address', exact: true }).fill(DATA.email);
  await page.getByRole('textbox', { name: 'Email Address', exact: true }).press('Tab');
  await page.getByRole('textbox', { name: 'Confirm Email Address' }).fill('mismatch@example.com');
  // Blur to trigger Vuetify validation on the confirm field
  await page.getByRole('textbox', { name: 'Confirm Email Address' }).press('Tab');

  await expect(page.getByText('Email addresses must match')).toBeVisible({ timeout: 5_000 });
  console.log('✅  Email mismatch error visible');

  // Fix the confirm email — mismatch error must clear
  await page.getByRole('textbox', { name: 'Confirm Email Address' }).fill(DATA.email);
  await page.getByRole('textbox', { name: 'Confirm Email Address' }).press('Tab');
  await expect(page.getByText('Email addresses must match')).not.toBeVisible({ timeout: 5_000 });
  await inc.assertEmailFilledCorrectly(DATA.email);
  console.log('✅  Email mismatch error cleared after fix — both fields match');

  // ── Section 2: People & Roles — required field validation ─────────────────
  await inc.clickAddPeopleAndRoles();
  await inc.clickStartByAddingTheIncorporator(); // now clicks "Add a Person"

  // Wait for the Add Person form to open
  await page.getByRole('textbox', { name: 'First Name' }).waitFor({ state: 'visible', timeout: 10_000 });

  // Click Done without filling any required fields — triggers all validation errors
  await page.getByRole('button', { name: 'Done' }).click();
  await page.waitForTimeout(500);

  // ── Assert all required field error messages ───────────────────────────────
  await expect(page.getByText('First name is required')).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText('Last name is required')).toBeVisible({ timeout: 5_000 });
  // Role errors appear under each unchecked role checkbox
  await expect(page.getByText('A role is required').first()).toBeVisible({ timeout: 5_000 });
  // Address field errors — "This field is required" under Street Address, City, Province, Postal Code
  await expect(page.getByText('This field is required').first()).toBeVisible({ timeout: 5_000 });
  console.log('✅  All required field errors visible on empty form submission');

  // ── Fill in required fields and verify errors clear ────────────────────────
  await page.getByRole('textbox', { name: 'First Name' }).fill('Vishnu');
  await page.getByRole('textbox', { name: 'Last Name' }).fill('Reddy');

  // Select Director role (clears the role error)
  await inc.selectDirectorRole();

  // Fill mailing address using standard text inputs (not PCA — Add Person uses manual entry)
  const addPersonForm = page.locator('#add-edit-org-person');
  await addPersonForm.getByRole('textbox', { name: 'Street Address', exact: true }).first().fill('7861 Welsley Dr');
  await addPersonForm.getByLabel('City').first().fill('Burnaby');
  await addPersonForm.getByRole('button', { name: 'Province' }).first().click();
  await page.getByRole('option', { name: 'British Columbia' }).click();
  await addPersonForm.getByLabel('Postal Code').first().fill('V5E 3X4');

  // Check "Delivery Address same as Mailing Address" to avoid the delivery address being empty
  await addPersonForm.getByRole('checkbox', { name: 'Delivery Address same as Mailing Address' }).check({ force: true });

  // All required field errors must now be gone
  await expect(page.getByText('First name is required')).not.toBeVisible({ timeout: 5_000 });
  await expect(page.getByText('Last name is required')).not.toBeVisible({ timeout: 5_000 });
  await expect(page.getByText('This field is required').first()).not.toBeVisible({ timeout: 5_000 });
  console.log('✅  All required field errors cleared after filling in valid data');

  // ── Section 3: Save person, skip Share Structure & Agreement, validate Review & Confirm ──

  // Save the person to mark Add People and Roles as complete
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Done' }).waitFor({ state: 'hidden', timeout: 10_000 });

  // Navigate to Create Share Structure — intentionally add nothing (leaves step ❌)
  await inc.clickCreateShareStructure();

  // Navigate to Incorporation Agreement — intentionally skip selecting an agreement (leaves step ❌)
  await inc.clickIncorporationAgreement();

  // Jump straight to Review and Confirm with two incomplete steps
  // Bypass the POM's waitFor (which waits for the complete-wizard field label)
  // and instead wait for the "File and Pay" button which is always present.
  await page.getByRole('link', { name: 'Review and Confirm' }).click();
  await page.getByRole('button', { name: 'File and Pay' }).waitFor({ state: 'visible', timeout: 15_000 });

  // ── Assert incomplete step warnings in the Review & Confirm summary ────────
  // Share Structure shows "This step is unfinished." with no share classes in the table
  await expect(page.getByText('This step is unfinished.').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('No data available')).toBeVisible({ timeout: 5_000 });
  console.log('✅  Share Structure "This step is unfinished." and empty table visible');

  // Incorporation Agreement shows "This step is unfinished. Return to this step to finish it"
  // Target the agreement section card specifically to avoid strict-mode ambiguity
  await expect(
    page.locator('#agreement-type-vcard').getByText('Return to this step to finish it')
  ).toBeVisible({ timeout: 5_000 });
  console.log('✅  Incorporation Agreement "Return to this step to finish it" visible');

  // ── Assert Confirm Completion section validation ───────────────────────────

  // Trigger legal name field validation by clicking in and tabbing out while empty
  const legalNameField = page.getByRole('textbox', { name: 'Legal name of completing party' });
  await legalNameField.click();
  await legalNameField.press('Tab');
  await expect(page.getByText('Please enter the full legal name of the completing party')).toBeVisible({ timeout: 5_000 });
  console.log('✅  "Please enter the full legal name of the completing party" error visible on empty field');

  // ── Assert File and Pay button is visible on Review & Confirm ─────────────
  await expect(page.getByRole('button', { name: 'File and Pay' })).toBeVisible();
  console.log('✅  File and Pay button visible — unfinished step warnings shown but submission not blocked at this stage');
});

test('Validation — Confirm email mismatch shows error and clears on fix', async ({ page }) => {
  test.setTimeout(5 * 60_000);
  const inc = new IncorporationPage(page);

  // Navigate through to the address/email section of the wizard
  await inc.gotoStaffDashboard();
  await inc.assertOnStaffDashboard();
  await inc.clickMyStaffBusinessRegistry();
  await inc.clickGetStartedBCBased();
  await inc.selectIncorporationOrRegistration();
  await inc.selectLimitedCompany();
  await inc.selectNumberedCompany();
  await inc.clickIncorporateNow();
  await inc.clickIncorporateNumberedCompany();
  await inc.dismissSurveyModal();

  await inc.fillRegisteredOfficeAddress(DATA.addressPartial, DATA.addressSuggestion);
  await inc.checkSameAsMailingAddress();

  // Enter primary email, then a mismatched confirm email
  await page.getByRole('textbox', { name: 'Email Address', exact: true }).fill(DATA.email);
  await page.getByRole('textbox', { name: 'Email Address', exact: true }).press('Tab');
  await page.getByRole('textbox', { name: 'Confirm Email Address' }).fill('mismatch@example.com');
  // Blur the field to trigger Vuetify validation
  await page.getByRole('textbox', { name: 'Confirm Email Address' }).press('Tab');

  // Validation error should appear in the Vuetify messages slot
  await expect(page.locator('.v-messages__message').first()).toBeVisible({ timeout: 5_000 });

  // Fix the confirm email — error should clear
  await page.getByRole('textbox', { name: 'Confirm Email Address' }).fill(DATA.email);
  await page.getByRole('textbox', { name: 'Confirm Email Address' }).press('Tab');
  await expect(page.locator('.v-messages__message')).not.toBeVisible({ timeout: 5_000 });

  // Both fields must now hold the same value
  await inc.assertEmailFilledCorrectly(DATA.email);
});

test('Validation — File and Pay stays disabled until certifier name and checkbox are complete', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  const inc = new IncorporationPage(page);

  // Run the full wizard up to Review & Confirm without actually filing
  await inc.gotoStaffDashboard();
  await inc.assertOnStaffDashboard();
  await inc.clickMyStaffBusinessRegistry();
  await inc.clickGetStartedBCBased();
  await inc.selectIncorporationOrRegistration();
  await inc.selectLimitedCompany();
  await inc.selectNumberedCompany();
  await inc.clickIncorporateNow();
  await inc.clickIncorporateNumberedCompany();
  await inc.dismissSurveyModal();

  await inc.fillRegisteredOfficeAddress(DATA.addressPartial, DATA.addressSuggestion);
  await inc.checkSameAsMailingAddress();
  await inc.fillEmail(DATA.email);

  await inc.clickAddPeopleAndRoles();
  await inc.clickStartByAddingTheIncorporator();
  await inc.selectDirectorRole();
  await inc.selectCompletingPartyRole();
  await inc.checkSamePersonAsAbove();
  await inc.clickDone();

  await inc.clickCreateShareStructure();
  await inc.clickAddShareClass();
  await inc.fillShareClass(DATA.shareClassName, DATA.maxShares, DATA.parValue);
  await inc.assertShareClassVisible(DATA.shareClassName);

  await inc.clickIncorporationAgreement();
  await inc.selectAgreementType();

  await inc.clickReviewAndConfirm();

  // Button must be disabled before any certification inputs are provided
  await expect(page.getByRole('button', { name: 'File and Pay' })).toBeDisabled();

  // Certifier name alone is not enough — button must remain disabled
  await inc.fillCertifierName(DATA.certifierName);
  await page.waitForTimeout(300);
  await expect(page.getByRole('button', { name: 'File and Pay' })).toBeDisabled();

  // Check the certify checkbox (Space bypasses Vuetify ripple overlay)
  await page.getByRole('checkbox', { name: /certifies/ }).press('Space');

  // Select No Fee payment
  await page.getByRole('radio', { name: 'No Fee' }).press('Space');
  await page.waitForTimeout(500);

  // File and Pay must now be enabled
  await inc.assertFileAndPayButtonEnabled();
});
