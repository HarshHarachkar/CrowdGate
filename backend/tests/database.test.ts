import "dotenv/config";

import test from "node:test";
import assert from "node:assert/strict";

import { pool } from "../src/database/database.js";

test("CrowdGate PostgreSQL Connection", async () => {

    const result = await pool.query<{
        database_name: string;
        connected: number;
    }>(
        `
        SELECT
            current_database() AS database_name,
            1 AS connected
        `
    );

    assert.equal(result.rows[0].connected, 1);

    // Tests must connect to the isolated database.
    assert.equal(
        result.rows[0].database_name,
        "crowdgate_test_db"
    );

});