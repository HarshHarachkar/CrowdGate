import { pool } from "./database.js";

import {
    showCleanupPreview
} from "./testCleanupPlanner.js";

import {
    showOwnedFixturePreview
} from "./ownedFixturePreview.js";

// ========================================
// COMBINED READ-ONLY CLEANUP PREVIEW
// ========================================

async function main(): Promise<void> {

    // Existing manifest-based preview.
    await showCleanupPreview();

    // New ownership-registry preview.
    await showOwnedFixturePreview();
}

try {

    await main();

} catch (error) {

    console.error(
        "\n❌ Test cleanup preview failed:",
        error
    );

    process.exitCode = 1;

} finally {

    await pool.end();
}