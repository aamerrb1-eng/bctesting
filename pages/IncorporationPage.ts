import { Page, expect } from '@playwright/test';

/**
 * IncorporationPage
 * Covers the full "Incorporate a Numbered Benefit Company" wizard.
 *
 * Steps (verified from recorded flow 2026-05-21):
 *   1. Staff Dashboard → My Staff Business Registry
 *   2. Get Started → Action dropdown → Incorporation or Registration
 *   3. Select Benefit Company → Numbered Company radio
 *   4. Incorporate Now → Incorporate a Numbered Company → dismiss modal
 *   5. Registered Office address (autocomplete)
 *   6. Email address
 *   7. Add People and Roles (incorporator / director / completing party)
 *   8. Share Structure (class name, max shares, par value)
 *   9. Incorporation Agreement
 *  10. Review and Confirm → certify → File and Pay
 *  11. Assert filing status on Business Dashboard
 */
export class IncorporationPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  // ── Step 1: Staff Dashboard ───────────────────────────────────────────────

  async gotoStaffDashboard() {
    await this.page.goto('https://test.account.bcregistry.gov.bc.ca/staff/dashboard/active');
    // networkidle never settles on the staff dashboard due to background polling
    await this.page.waitForLoadState('load');
    await this.page.getByRole('button', { name: 'My Staff Business Registry' }).waitFor({ state: 'visible', timeout: 30_000 });
  }

  async clickMyStaffBusinessRegistry() {
    await this.page.getByRole('button', { name: 'My Staff Business Registry' }).click();
    await this.page.getByRole('link', { name: 'Get Started with a B.C. Based' }).waitFor({ state: 'visible', timeout: 15_000 });
  }

  // ── Step 2: Start incorporation ───────────────────────────────────────────

  async clickGetStartedBCBased() {
    await this.page.getByRole('link', { name: 'Get Started with a B.C. Based' }).click();
    await this.page.getByRole('textbox', { name: 'Action', exact: true }).waitFor({ state: 'visible', timeout: 15_000 });
  }

  async selectIncorporationOrRegistration() {
    // Action dropdown — two visible text nodes in the same option row
    await this.page.getByRole('textbox', { name: 'Action', exact: true }).click();
    await this.page.getByText('For businesses that do not').click();
    await this.page.getByText('Start a new BC-based business').click();
  }

  // ── Step 3: Business type ─────────────────────────────────────────────────

  async selectBenefitCompany() {
    // Business type dropdown → View all types → Benefit Company button
    await this.page.getByRole('textbox', { name: 'Select type of business in B.' }).click();
    await this.page.getByText('View all business types').click();
    await this.page.getByRole('button', { name: 'Benefit Company' }).click();
  }

  async selectLimitedCompany() {
    // Business type dropdown → View all types → Limited Company button
    await this.page.getByRole('textbox', { name: 'Select type of business in B.' }).click();
    await this.page.getByText('View all business types').click();
    await this.page.getByRole('button', { name: 'Limited Company' }).click();
  }

  async selectUnlimitedLiabilityCompany() {
    // Business type dropdown → View all types → Unlimited Liability Company button
    await this.page.getByRole('textbox', { name: 'Select type of business in B.' }).click();
    await this.page.getByText('View all business types').click();
    await this.page.getByRole('button', { name: 'Unlimited Liability Company' }).click();
  }

  async selectNumberedCompany() {
    // Radio button for Numbered Company, then confirm by clicking label text
    await this.page.locator('div:nth-child(2) > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
    await this.page.getByText('Numbered Company').click();
  }

  async clickIncorporateNow() {
    await this.page.getByRole('button', { name: 'Incorporate Now' }).click();
  }

  async clickIncorporateNumberedCompany() {
    await this.page.getByRole('button', { name: 'Incorporate a Numbered Company' }).click();
    await this.page.waitForLoadState('load');
  }

  async dismissSurveyModal() {
    // Modal may show "Not Right Now" text button or just an X close button depending on company type
    const notRightNow = this.page.getByRole('button', { name: 'Not Right Now' });
    const closeBtn = this.page.getByRole('button').filter({ hasText: /^$/ }).first();
    try {
      await notRightNow.waitFor({ state: 'visible', timeout: 8_000 });
      await notRightNow.click();
    } catch {
      await closeBtn.waitFor({ state: 'visible', timeout: 8_000 });
      await closeBtn.click();
    }
    await this.page.locator('#street-address-3').waitFor({ state: 'visible', timeout: 20_000 });
  }

  // ── Step 5: Registered Office address ────────────────────────────────────

  async fillRegisteredOfficeAddress(streetPartial: string, fullAddressSuggestion: string) {
    await this.page.locator('#street-address-3').click();
    // pressSequentially triggers PCA autocomplete input events (fill() bypasses them)
    await this.page.locator('#street-address-3').pressSequentially(streetPartial, { delay: 80 });
    // Dropdown item: <div class="pcaitem" title="7861 Welsley Dr">
    await this.page.locator(`.pcaitem[title="${fullAddressSuggestion}"]`).waitFor({ state: 'visible', timeout: 15_000 });
    await this.page.locator(`.pcaitem[title="${fullAddressSuggestion}"]`).click();
  }

  async checkSameAsMailingAddress() {
    // First "Same as Mailing Address" checkbox — copies registered → mailing
    await this.page.locator('.v-input.inherit-checkbox > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').first().click();
  }

  // ── Step 6: Email ─────────────────────────────────────────────────────────

  async fillEmail(email: string) {
    await this.page.getByRole('textbox', { name: 'Email Address', exact: true }).fill(email);
    await this.page.getByRole('textbox', { name: 'Email Address', exact: true }).press('Tab');
    await this.page.getByRole('textbox', { name: 'Confirm Email Address' }).fill(email);
  }

  // ── Step 7: Add People and Roles ──────────────────────────────────────────

  async clickAddPeopleAndRoles() {
    await this.page.getByRole('link', { name: 'Add People and Roles' }).click();
    await this.page.getByRole('button', { name: 'Add a Person' }).waitFor({ state: 'visible', timeout: 15_000 });
  }

  async clickStartByAddingTheIncorporator() {
    await this.page.getByRole('button', { name: 'Add a Person' }).click();
  }

  async selectIncorporatorRole() {
    // Incorporator role label — clicks the Incorporator checkbox by its label text
    await this.page.locator('div').filter({ hasText: /^Incorporator$/ }).nth(2).click();
  }

  async selectDirectorRole() {
    // Director checkbox (2nd checkbox in the roles row)
    await this.page.locator('.row.align-center > div:nth-child(2) > .v-input > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  }

  async selectCompletingPartyRole() {
    // Completing Party checkbox (3rd checkbox in the roles row)
    await this.page.locator('div:nth-child(3) > .v-input > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  }

  async checkSamePersonAsAbove() {
    // "Same as above" checkbox on the completing party address section
    await this.page.locator('.v-form > div > .v-input.inherit-checkbox > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  }

  async clickDone() {
    await this.page.getByRole('button', { name: 'Done' }).click();
    await this.page.getByRole('button', { name: 'Done' }).waitFor({ state: 'hidden', timeout: 10_000 });
  }

  // ── Step 8: Share Structure ───────────────────────────────────────────────

  async clickCreateShareStructure() {
    await this.page.getByRole('link', { name: 'Create Share Structure' }).click();
    await this.page.getByRole('button', { name: 'Add Share Class' }).waitFor({ state: 'visible', timeout: 15_000 });
  }

  async clickAddShareClass() {
    await this.page.getByRole('button', { name: 'Add Share Class' }).click();
  }

  async fillShareClassNoMax(className: string) {
    // ULC share class: no maximum shares, par value selected via radio button
    await this.page.getByRole('textbox', { name: 'Class Name [Shares]' }).fill(className);
    await this.page.getByText('No maximum').click();
    await this.page.locator('div:nth-child(5) > div > div > .v-input--radio-group__input > div:nth-child(2) > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
    await this.clickDone();
  }

  async fillShareClass(className: string, maxShares: string, parValue: string) {
    await this.page.getByRole('textbox', { name: 'Class Name [Shares]' }).fill(className);
    await this.page.getByRole('spinbutton', { name: 'Maximum Number of Shares' }).fill(maxShares);
    // Enable the Par Value field by clicking its label/toggle area
    await this.page.locator('div').filter({ hasText: /^Par Value$/ }).nth(1).click();
    await this.page.getByRole('spinbutton', { name: 'Par Value' }).fill(parValue);
    await this.clickDone();
  }

  // ── Step 9: Incorporation Agreement ──────────────────────────────────────

  async clickIncorporationAgreement() {
    await this.page.getByRole('link', { name: 'Incorporation Agreement' }).click();
    await this.page.locator('.v-radio').first().waitFor({ state: 'visible', timeout: 15_000 });
  }

  async selectAgreementType() {
    // First radio button — Table version of the agreement (Benefit Company)
    await this.page.locator('.v-radio > .v-input--selection-controls__input > .v-input--selection-controls__ripple').first().click();
  }

  async clickULCIncorporationAgreement() {
    // ULC agreement page has a checkbox instead of radio buttons — wait for that
    await this.page.getByRole('link', { name: 'Incorporation Agreement' }).click();
    await this.page.locator('.v-input.ml-6').waitFor({ state: 'visible', timeout: 15_000 });
  }

  async selectULCAgreementType() {
    // ULC agreement checkbox
    await this.page.locator('.v-input.ml-6 > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  }

  // ── Step 10: Review and Confirm ───────────────────────────────────────────

  async clickReviewAndConfirm() {
    await this.page.getByRole('link', { name: 'Review and Confirm' }).click();
    await this.page.getByRole('textbox', { name: 'Legal name of authorized' }).waitFor({ state: 'visible', timeout: 15_000 });
  }

  async fillCertifierName(name: string) {
    await this.page.getByRole('textbox', { name: 'Legal name of authorized' }).fill(name);
  }

  async checkCertifyCheckbox() {
    await this.page.locator('.v-input.mt-0.pa-5 > .v-input__control > .v-input__slot > .v-input--selection-controls__input > .v-input--selection-controls__ripple').click();
  }

  async selectNoFeePayment() {
    await this.page.getByText('No Fee').click();
  }

  async clickFileAndPay() {
    await this.page.getByRole('button', { name: 'File and Pay' }).click();
    await this.page.waitForURL(/business-dashboard\.bcregistry\.gov\.bc\.ca/, { timeout: 60_000 });
    await this.page.waitForLoadState('load');
  }

  // ── Step 11: Business Dashboard ───────────────────────────────────────────

  async clickRetrieveBusinessInformation() {
    await this.page.getByRole('button', { name: 'Retrieve Business Information' }).click();
    await this.page.waitForLoadState('load');
  }

  // ── Assertions ────────────────────────────────────────────────────────────

  async assertOnStaffDashboard() {
    await expect(this.page).toHaveURL(/staff\/dashboard/);
    await expect(
      this.page.getByRole('button', { name: 'My Staff Business Registry' })
    ).toBeVisible();
  }

  async assertAddressFilledCorrectly() {
    await expect(this.page.locator('#street-address-3')).not.toHaveValue('');
  }

  async assertEmailFilledCorrectly(email: string) {
    await expect(
      this.page.getByRole('textbox', { name: 'Email Address', exact: true })
    ).toHaveValue(email);
    await expect(
      this.page.getByRole('textbox', { name: 'Confirm Email Address' })
    ).toHaveValue(email);
  }

  async assertShareClassVisible(className: string) {
    await expect(this.page.getByText(className).first()).toBeVisible();
  }

  async assertNoFeeSelected() {
    await expect(this.page.getByText('No Fee')).toBeVisible();
  }

  async assertFileAndPayButtonEnabled() {
    await expect(
      this.page.getByRole('button', { name: 'File and Pay' })
    ).toBeEnabled();
  }

  async assertBusinessDashboardLoaded() {
    await expect(this.page).toHaveURL(/business-dashboard\.bcregistry\.gov\.bc\.ca/);
  }

  async assertFilingStatusOnDashboard(expectedStatus: string) {
    await expect(this.page.getByText(expectedStatus)).toBeVisible({ timeout: 30_000 });
  }

  async assertBusinessType(expectedType: string) {
    await expect(this.page.locator('#bcros-business-details')).toContainText(expectedType);
  }

  async assertBusinessName(expectedName: string) {
    await expect(this.page.getByRole('heading', { name: expectedName })).toBeVisible();
  }
}
