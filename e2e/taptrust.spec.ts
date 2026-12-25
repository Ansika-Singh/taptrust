import { expect, test } from "@playwright/test";

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

test.describe("TapTrust End-to-End Flows", () => {
  test("1. landing page & health endpoint OK", async ({ page, request }) => {
    const health = await request.get("/api/health");
    expect(health.ok()).toBe(true);
    const json = await health.json();
    expect(json.ok).toBe(true);

    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Verify your age/i })).toBeVisible();
    await expect(page.getByText(/Not affiliated with UIDAI/i).first()).toBeVisible();
  });

  test("2. upload, wallet, and verify pages render cleanly without manual DOB", async ({
    page,
  }) => {
    await page.goto("/upload");
    await expect(
      page.getByRole("heading", { name: /Upload Document & Save Record/i }),
    ).toBeVisible();
    // Ensure manual Date of Birth input was removed
    await expect(page.locator('input[type="date"]')).toHaveCount(0);

    await page.goto("/wallet");
    await expect(page.getByRole("heading", { name: /Identity Wallet/i })).toBeVisible();
    await expect(page.locator("#wallet-search")).toBeVisible();

    await page.goto("/verify");
    await expect(
      page.getByRole("heading", { name: /Verify Guest Entry/i }),
    ).toBeVisible();
  });

  test("3. zero-exposure API lifecycle, suspicious doc block, phone QR Send & Verify, and delete", async ({
    page,
    request,
  }) => {
    // Suspicious / AI-tampered document must be blocked server-side with HTTP 422
    const blockedRes = await request.post("/api/records", {
      data: {
        username: "Blocked Fake User",
        docType: "Aadhaar Card",
        dob: "2000-01-01",
        authenticityStatus: "suspicious",
        documentImage: TINY_PNG,
        faceImage: TINY_PNG,
      },
    });
    expect(blockedRes.status()).toBe(422);

    // Valid adult record creation
    const createRes = await request.post("/api/records", {
      data: {
        username: "Aarav E2E Guest",
        docType: "Aadhaar Card",
        dob: "2000-01-15",
        authenticityStatus: "real",
        docLast4: "4821",
        documentImage: TINY_PNG,
        faceImage: TINY_PNG,
      },
    });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    expect(created.ok).toBe(true);
    expect(created.record.isAdult).toBe(true);
    for (const secret of ["documentImage", "dob", "age", "docLast4", "faceImage"]) {
      expect(secret in created.record).toBe(false);
    }
    const id = created.record.id as string;

    try {
      // Search returns safe DTOs only
      const searchRes = await request.get("/api/records?q=Aarav%20E2E");
      expect(searchRes.ok()).toBe(true);
      const searched = await searchRes.json();
      const found = (searched.records as Array<Record<string, unknown>>).find(
        (r) => r.id === id,
      );
      expect(found).toBeTruthy();
      for (const secret of ["documentImage", "dob", "age", "docLast4", "faceImage"]) {
        expect(secret in (found ?? {})).toBe(false);
      }

      // Dedicated /face endpoint never exposes documentImage or dob
      const faceRes = await request.get(`/api/records/${id}/face`);
      expect(faceRes.ok()).toBe(true);
      const faceJson = await faceRes.json();
      expect(typeof faceJson.faceImage).toBe("string");
      expect("documentImage" in faceJson).toBe(false);
      expect("dob" in faceJson).toBe(false);

      // Returning check-in increments visitCount and issues fresh code
      const checkinRes = await request.post(`/api/records/${id}/checkin`);
      expect(checkinRes.ok()).toBe(true);
      const checkinJson = await checkinRes.json();
      expect(checkinJson.record.visitCount).toBe(1);
      const code = checkinJson.record.verifyCode as string;

      // Verify by code hides all sensitive document details
      const verifyRes = await request.get(`/api/records/verify?code=${encodeURIComponent(code)}`);
      expect(verifyRes.ok()).toBe(true);
      const verifyJson = await verifyRes.json();
      expect(verifyJson.codeExpired).toBe(false);
      expect(verifyJson.record.isAdult).toBe(true);
      for (const secret of ["documentImage", "dob", "age", "docLast4", "faceImage"]) {
        expect(secret in verifyJson.record).toBe(false);
      }

      // Phone camera QR scan landing (?code=...&auto=1) -> Send & Verify -> PASSED 18+
      await page.goto(`/verify?code=${encodeURIComponent(code)}&auto=1`);
      await expect(page.getByText(/Ready to Send & Verify/i)).toBeVisible();
      await page.getByRole("button", { name: /Send & Verify 18\+/i }).click();
      await expect(page.getByText(/PASSED — Hotel \/ Event \(18\+\)/i)).toBeVisible();
      await expect(page.getByText(/Document Details Protected/i)).toBeVisible();

      // Dual-screen live sync endpoint reports phone verification completed
      const statusRes = await request.get(`/api/records/${id}/status`);
      expect(statusRes.ok()).toBe(true);
      const statusJson = await statusRes.json();
      expect(statusJson.verifiedByPhoneAt).toBeTruthy();

      // Replay attack blocked: reusing the same QR/code MUST return codeUsed: true
      const replayRes = await request.get(`/api/records/verify?code=${encodeURIComponent(code)}`);
      expect(replayRes.ok()).toBe(true);
      const replayJson = await replayRes.json();
      expect(replayJson.codeUsed).toBe(true);
    } finally {
      const delRes = await request.delete(`/api/records/${id}`);
      expect(delRes.ok()).toBe(true);
    }
  });
});
