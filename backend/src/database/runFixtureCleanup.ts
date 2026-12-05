import { pool } from "./database.js";

import {
    cleanupFixture
} from "./testFixtureCleanup.js";

// ========================================
// CROWDGATE FIXTURE CLEANUP COMMAND
// ========================================

async function main(): Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Cleanup requires NODE_ENV=test"
        );
    }

    const args = process.argv.slice(2);

    const fixtureIndex =
        args.indexOf("--fixture-id");

    if (
        fixtureIndex === -1 ||
        !args[fixtureIndex + 1]
    ) {
        throw new Error(
            "Required argument: --fixture-id <UUID>"
        );
    }

    const fixtureId =
        args[fixtureIndex + 1];

    const apply = args.includes("--apply");

    if (apply) {
        console.log(
            "⚠️ EXPLICIT CLEANUP MODE ENABLED"
        );
    } else {
        console.log(
            "🔍 DRY-RUN MODE — NO DELETION"
        );
    }

    const result = await cleanupFixture(
        fixtureId,
        apply
    );

    console.log(
        "\n========================================"
    );

    console.log(
        " CROWDGATE FIXTURE CLEANUP"
    );

    console.log(
        "========================================"
    );

    console.log(
        `Fixture ID: ${result.fixtureId}`
    );

    console.log(
        `User ID: ${result.userId}`
    );

    console.log(
        `Email: ${result.email}`
    );

    console.log(
        `Deleted: ${result.deleted}`
    );

    console.log(
        "========================================\n"
    );
}

try {

    await main();

} catch (error) {

    console.error(
        "\n❌ Fixture cleanup failed:",
        error
    );

    process.exitCode = 1;

} finally {

    await pool.end();
}   