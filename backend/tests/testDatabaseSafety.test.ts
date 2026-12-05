import test from "node:test";
import assert from "node:assert/strict";

import { pool } from "../src/database/database.js";

test("Test database isolation", async () => {

    const result = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    assert.equal(
        result.rows[0].database_name,
        "crowdgate_test_db",
        "Tests must not run against the development database"
    );
});