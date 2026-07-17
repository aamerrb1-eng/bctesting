import { test, expect } from '@playwright/test';
import { IncorporationPage } from '../../pages/IncorporationPage';

/**
 * E2E: Incorporate a Numbered Unlimited Liability Company
 *
 * Flow (same wizard as Benefit Company, ULC-specific selections):
 *   Staff Dashboard → My Staff Business Registry
 *   → Get Started → Unlimited Liability Company → Numbered Company
 *   → Incorporate Now → wizard
 *   → Office Address → Email → People & Roles (Incorporator + Completing Party)
 *   → Share Structure (No Maximum shares) → Agreement → Review → File and Pay
 *   → Poll for "Incorporation Complete" → Retrieve Business Information
 *   → Assert B.C. UNLIMITED LIABILITY COMPANY heading
 */

const DATA = {
  addressPartial: '7861 welsley drive',
  addressSuggestion: '7861 Welsley Dr',
  email: 'vvr@gmail.com',
  shareClassName: 'share1',
  certifierName: 'vtt',
};

test('E2E: Incorporate Numbered Unlimited Liability Company', async ({ page }) => {
  test.setTimeout(15 * 60_000); // 15 min — wizard (~3 min) + polling for Incorporation Complete (up to ~8 min)
  const inc = new IncorporationPage(page);

  // 1. Staff Dashboard
  await inc.gotoStaffDashboard();
  await inc.assertOnStaffDashboard();

  // 2. Start incorporation
  await inc.clickMyStaffBusinessRegistry();
  await inc.clickGetStartedBCBased();
  await inc.selectIncorporationOrRegistration();

  // 3. Business type — Unlimited Liability Company
  await inc.selectUnlimitedLiabilityCompany();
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

  // 6. People and Roles — Incorporator + Completing Party (no Director for ULC)
  await inc.clickAddPeopleAndRoles();
  await inc.clickStartByAddingTheIncorporator();
  await inc.selectIncorporatorRole();
  await inc.selectCompletingPartyRole();
  await inc.checkSamePersonAsAbove();
  await inc.clickDone();

  // 7. Share Structure — No maximum shares
  await inc.clickCreateShareStructure();
  await inc.clickAddShareClass();
  await inc.fillShareClassNoMax(DATA.shareClassName);
  await inc.assertShareClassVisible(DATA.shareClassName);

  // 8. Incorporation Agreement
  await inc.clickULCIncorporationAgreement();
  await inc.selectULCAgreementType();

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
  await expect(page.getByRole('heading')).toContainText('B.C. UNLIMITED LIABILITY COMPANY');
});
