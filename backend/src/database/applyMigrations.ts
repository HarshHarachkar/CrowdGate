import { pool } from "./database.js";

import {
    executePendingMigrations
} from "./migrationExecutor.js";

// ========================================
// EXPLICIT EXECUTION AUTHORIZATION
// ========================================

async function main(): Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Migration execution is restricted to test mode"
        );
    }

    if (!process.argv.includes("--apply")) {

        throw new Error(
            "Migration execution requires explicit --apply flag"
        );
    }

    await executePendingMigrations();
}

try {

    await main();

} catch (error) {

    console.error(
        "\n❌ Migration execution failed:",
        error
    );

    process.exitCode = 1;

} finally {

    await pool.end();
}   