import { test, expect } from "@playwright/test";

test.describe("Offline Autosave & Network Reconnection Resilience", () => {
  test("should buffer answers in localStorage when offline and auto-flush queue upon reconnection", async ({
    page,
    context,
  }) => {
    // 1. Navigate to exam simulator
    await page.goto("/exam/clerkship-407a8e5e");

    // Clear any previous queued test data from localStorage
    await page.evaluate(() => localStorage.removeItem("wb_offline_sync_queue"));

    // Dismiss guest prompt if displayed
    const guestDrillBtn = page.getByTestId("start-guest-drill-btn");
    if (await guestDrillBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
      await guestDrillBtn.click();
    }

    // Verify initial online status
    await expect(page.getByTestId("question-card")).toBeVisible();
    await expect(page.getByTestId("sync-status-online")).toBeVisible();
    await expect(page.getByText(/Online · Autosaved/i)).toBeVisible();

    // 2. Simulate complete network drop
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));

    // 3. Select an option while offline
    const optionB = page.getByTestId("option-B");
    await expect(optionB).toBeVisible();
    await optionB.click();

    // 4. Assert that "Offline: Saving locally" badge appears
    const offlineBadge = page.getByTestId("sync-status-offline");
    await expect(offlineBadge).toBeVisible();
    await expect(page.getByText(/Offline: Saving locally/i)).toBeVisible();

    // 5. Assert that the localStorage key `wb_offline_sync_queue` has length > 0
    const queueData = await page.evaluate(() => {
      const raw = localStorage.getItem("wb_offline_sync_queue");
      return raw ? JSON.parse(raw) : [];
    });

    expect(Array.isArray(queueData)).toBe(true);
    expect(queueData.length).toBeGreaterThan(0);
    expect(queueData[0]).toMatchObject({
      question_id: expect.any(String),
      selected_option_id: expect.any(String),
    });

    // 6. Restore connectivity & fire reconnection event
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));

    // 7. Assert that UI transitions from "Syncing" to "Online · Autosaved"
    // Note: On fast local execution, "Syncing" may be brief, so assert that "Online · Autosaved" is restored
    await expect(page.getByTestId("sync-status-online")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Online · Autosaved/i)).toBeVisible();

    // 8. Assert that the offline sync queue is cleared after successful flush
    const finalQueue = await page.evaluate(() => {
      const raw = localStorage.getItem("wb_offline_sync_queue");
      return raw ? JSON.parse(raw) : [];
    });
    expect(finalQueue.length).toBe(0);
  });
});
