import { expect, test } from "@playwright/test";

async function ownerLogin(page: import("@playwright/test").Page) {
  await page.goto("/owner");
  await page.locator("#owner-passcode").fill(process.env.OWNER_PASSCODE || "demo1234");
  await page.getByRole("button", { name: /Sign in as Owner/i }).click();
  await expect(page).toHaveURL(/\/owner\/devices/);
}

async function onboardPersona(
  page: import("@playwright/test").Page,
  persona: "Aarav Rao" | "Meera Nair" | "Kabir Shah",
) {
  await page.goto("/wallet/onboard");
  const pinInput = page.locator("#onboard-pin");
  if (await pinInput.isVisible().catch(() => false)) {
    await pinInput.fill("1234");
    await page.getByRole("button", { name: /Create Encrypted Keypair|Unlock & Continue/i }).click();
  }
  await page.getByRole("button", { name: new RegExp(persona, "i") }).click();
  await expect(page.locator("#ekyc-xml")).toContainText("OfflinePaperlessKyc");
  await page.getByRole("button", { name: /Verify XMLDSig & Issue Credential/i }).click();
  await expect(page.getByText(/Signature Verified!/i)).toBeVisible();
  await page.getByRole("button", { name: /Go to Wallet/i }).click();
  await expect(page.getByText(persona)).toBeVisible();
}

test.describe("TapTrust End-to-End Flows (PART K)", () => {
  test("1. landing page & health endpoint OK", async ({ page, request }) => {
    const health = await request.get("/api/health");
    expect(health.ok()).toBe(true);
    const json = await health.json();
    expect(json.ok).toBe(true);

    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Prove a claim/i })).toBeVisible();
    await expect(page.getByText(/Not affiliated with UIDAI/i)).toBeVisible();
  });

  test("2-6. full wallet, invite, GRANTED, Meera DENIED, Kabir DENIED, revoke, offline sync", async ({
    browser,
  }) => {
    const readerCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const walletCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const readerPage = await readerCtx.newPage();
    const walletPage = await walletCtx.newPage();

    try {
      // Pair Hostel Gate A simulated reader
      await readerPage.goto("/sim/reader/dev_hostel_gate");
      const pairBtn = readerPage.getByRole("button", { name: /Pair Reader/i });
      if (await pairBtn.isVisible().catch(() => false)) {
        await readerPage.locator("#pair-code").fill("GATEA001");
        await pairBtn.click();
      }
      await expect(readerPage.getByTestId("relay-code-display")).not.toHaveText("……");
      await expect(readerPage.getByTestId("relay-code-display")).not.toHaveText("");

      // (1) Onboard Aarav Rao
      await onboardPersona(walletPage, "Aarav Rao");
      await expect(walletPage.getByText(/SAMPLE DATA/i)).toBeVisible();
      await expect(walletPage.getByText(/XXXX-XXXX-0000/i)).toBeVisible();

      // (2) Accept hostel-a invite grant
      await walletPage.goto("/wallet/join?token=INV-HOSTEL-DEMO");
      await walletPage.getByRole("button", { name: /Accept & Store Grant/i }).click();
      await expect(walletPage.getByText(/Grant Received!/i)).toBeVisible();

      // Present pass to reader -> GRANTED
      const code1 = (await readerPage.getByTestId("relay-code-display").innerText()).trim();
      await walletPage.goto(`/wallet/present?code=${code1}`);
      await walletPage.getByRole("button", { name: /Verify Reader & Review Request/i }).click();
      await expect(walletPage.getByText(/This device WILL learn/i)).toBeVisible();
      await expect(walletPage.getByText(/This device will NOT learn/i)).toBeVisible();
      await walletPage.getByRole("button", { name: /Approve & Send/i }).click();
      await expect(walletPage.getByText(/Pass Submitted!/i)).toBeVisible();
      await expect(readerPage.getByTestId("reader-result")).toContainText("GRANTED");
      await expect(readerPage.getByTestId("reader-result")).toContainText("OK");

      // (3) Meera (17) -> DENIED ERR_CLAIM_FAIL
      await onboardPersona(walletPage, "Meera Nair");
      const code2 = (await readerPage.getByTestId("relay-code-display").innerText()).trim();
      await walletPage.goto(`/wallet/present?code=${code2}`);
      await walletPage.getByRole("button", { name: /Verify Reader & Review Request/i }).click();
      await walletPage.getByRole("button", { name: /Approve & Send/i }).click();
      await expect(readerPage.getByTestId("reader-result")).toContainText("DENIED");
      await expect(readerPage.getByTestId("reader-result")).toContainText("ERR_CLAIM_FAIL");

      // (4) Kabir (adult, no grant) -> DENIED ERR_GRANT_MISSING
      const freshKabirCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const kabirPage = await freshKabirCtx.newPage();
      await onboardPersona(kabirPage, "Kabir Shah");
      const code3 = (await readerPage.getByTestId("relay-code-display").innerText()).trim();
      await kabirPage.goto(`/wallet/present?code=${code3}`);
      await kabirPage.getByRole("button", { name: /Verify Reader & Review Request/i }).click();
      await kabirPage.getByRole("button", { name: /Approve & Send/i }).click();
      await expect(readerPage.getByTestId("reader-result")).toContainText("DENIED");
      await expect(readerPage.getByTestId("reader-result")).toContainText("ERR_GRANT_MISSING");
      await freshKabirCtx.close();

      // (5) Owner revokes Aarav's grant -> refresh reader -> DENIED ERR_REVOKED
      await onboardPersona(walletPage, "Aarav Rao");
      const ownerPage = await readerCtx.newPage();
      await ownerLogin(ownerPage);
      await ownerPage.goto("/owner/members");
      const revokeBtn = ownerPage.getByRole("button", { name: /Revoke/i }).first();
      await revokeBtn.click();
      await expect(ownerPage.getByText(/Grant revoked!/i)).toBeVisible();
      await ownerPage.close();

      await readerPage.getByRole("button", { name: /Refresh Policy/i }).click();
      await expect(readerPage.getByText(/Policy refreshed/i)).toBeVisible();
      const code4 = (await readerPage.getByTestId("relay-code-display").innerText()).trim();
      await walletPage.goto(`/wallet/present?code=${code4}`);
      await walletPage.getByRole("button", { name: /Verify Reader & Review Request/i }).click();
      await walletPage.getByRole("button", { name: /Approve & Send/i }).click();
      await expect(readerPage.getByTestId("reader-result")).toContainText("DENIED");
      await expect(readerPage.getByTestId("reader-result")).toContainText("ERR_REVOKED");

      // (6) Offline toggle works & restores cleanly
      await readerPage.getByRole("button", { name: /Simulate Network Loss/i }).click();
      await expect(readerPage.getByText(/Network loss simulated/i)).toBeVisible();
      await readerPage.getByRole("button", { name: /Restore Network/i }).click();
      await expect(readerPage.getByText(/Network restored/i)).toBeVisible();
    } finally {
      await readerCtx.close();
      await walletCtx.close();
    }
  });

  test("7. locker metered session -> mock UPI pay -> signed receipt", async ({ browser }) => {
    const readerCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const walletCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const readerPage = await readerCtx.newPage();
    const walletPage = await walletCtx.newPage();

    try {
      await readerPage.goto("/sim/reader/dev_locker_07");
      const pairBtn = readerPage.getByRole("button", { name: /Pair Reader/i });
      if (await pairBtn.isVisible().catch(() => false)) {
        await readerPage.locator("#pair-code").fill("LOCKR007");
        await pairBtn.click();
      }
      await expect(readerPage.getByTestId("relay-code-display")).not.toHaveText("……");

      await onboardPersona(walletPage, "Aarav Rao");
      const code = (await readerPage.getByTestId("relay-code-display").innerText()).trim();
      await walletPage.goto(`/wallet/present?code=${code}`);
      await walletPage.getByRole("button", { name: /Verify Reader & Review Request/i }).click();
      await walletPage.getByRole("button", { name: /Approve & Send/i }).click();

      await expect(readerPage.getByTestId("reader-result")).toContainText("GRANTED");
      await readerPage.getByRole("button", { name: /End Session & Bill/i }).click();
      await expect(readerPage.getByText(/MOCK PAYMENT/i)).toBeVisible();
      await readerPage.getByRole("button", { name: /Simulate Successful Payment/i }).click();
      await expect(readerPage.getByText(/Signed Receipt Issued/i)).toBeVisible();
    } finally {
      await readerCtx.close();
      await walletCtx.close();
    }
  });

  test("8. audit anchor batch -> inclusion proof verifies -> tamper toggle fails", async ({
    page,
  }) => {
    await ownerLogin(page);
    await page.goto("/owner/audit");
    await expect(page.getByTestId("audit-proof-status")).toContainText("VERIFIED");
    await page.getByLabel(/Simulate tampering/i).check();
    await expect(page.getByTestId("audit-proof-status")).toContainText("TAMPER DETECTED");

    // Also test public /verify page
    await page.goto("/verify");
    await page.getByRole("button", { name: /Load Sample Proof/i }).click();
    await page.getByRole("button", { name: /Verify Inclusion Proof/i }).click();
    await expect(page.getByText(/VALID PROOF/i)).toBeVisible();
  });
});
