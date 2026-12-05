import { pool } from "./database.js";

import {
    inspectTestFixtures
} from "./testFixtureInspector.js";

async function main(): Promise<void> {

    await inspectTestFixtures();
}

try {

    await main();

} catch (error) {

    console.error(
        "\n❌ Fixture inspection failed:",
        error
    );

    process.exitCode = 1;

} finally {

    await pool.end();
}