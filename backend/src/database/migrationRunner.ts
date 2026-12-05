// ========================================
// CROWDGATE MIGRATION RUNNER
// READ-ONLY PLANNING MODE
// ========================================

import { pool } from "./database.js";

import {
    verifyMigrationDatabase,
    readMigrationFiles,
    readMigrationHistory,
    createMigrationPlan
} from "./migrationPlanner.js";

// ========================================
// MAIN FUNCTION
// ========================================

async function runMigrationPlanner():
    Promise<void> {

    if (process.env.NODE_ENV !== "test") {

        throw new Error(
            "Migration planner is restricted to test mode"
        );
    }

    const client = await pool.connect();

    try {

        // ====================================
        // STEP 1: VERIFY DATABASE
        // ====================================

        await verifyMigrationDatabase(client);

        console.log(
            "\n✅ Database verified: crowdgate_test_db"
        );

        // ====================================
        // STEP 2: LOAD MIGRATION FILES
        // ====================================

        const files =
            await readMigrationFiles();

        console.log(
            `✅ Migration files found: ${files.length}`
        );

        // ====================================
        // STEP 3: LOAD HISTORY
        // ====================================

        const history =
            await readMigrationHistory(client);

        console.log(
            `✅ Migration history records: ${history.length}`
        );

        // ====================================
        // STEP 4: GENERATE PLAN
        // ====================================

        const plan = createMigrationPlan(
            files,
            history
        );

        console.log(
            "\n========================================"
        );

        console.log(
            " CROWDGATE MIGRATION PLAN"
        );

        console.log(
            "========================================\n"
        );

        // ====================================
        // STEP 5: DISPLAY PLAN
        // ====================================

        for (const migration of plan) {

            const status = migration.status
                ? ` (${migration.status})`
                : "";

            console.log(
                `${migration.action.padEnd(12)} ${migration.filename}${status}`
            );
        }

        // ====================================
        // STEP 6: SUMMARY
        // ====================================

        const pending = plan.filter(
            (item) =>
                item.action === "PENDING"
        );

        const skipped = plan.filter(
            (item) =>
                item.action === "SKIP"
        );

        const superseded = plan.filter(
            (item) =>
                item.action === "SUPERSEDED"
        );

        console.log(
            "\n----------------------------------------"
        );

        console.log(
            `Total migrations: ${plan.length}`
        );

        console.log(
            `Previously applied/baselined: ${skipped.length}`
        );

        console.log(
            `Superseded: ${superseded.length}`
        );

        console.log(
            `Pending: ${pending.length}`
        );

        console.log(
            "----------------------------------------"
        );

        console.log(
            "\n✅ Migration planning completed"
        );

        console.log(
            "✅ No database modifications performed"
        );

        console.log(
            "⚠️ Migration execution is not enabled\n"
        );

    } finally {

        client.release();
    }
}

// ========================================
// EXECUTION
// ========================================

try {

    await runMigrationPlanner();

} catch (error) {

    console.error(
        "\n❌ Migration planning failed:",
        error
    );

    process.exitCode = 1;

} finally {

    await pool.end();
}