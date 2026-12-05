import test from "node:test";
import assert from "node:assert/strict";

import {
    createMigrationPlan
} from "../src/database/migrationPlanner.js";

import type {
    MigrationFile,
    MigrationHistoryRecord
} from "../src/database/migrationPlanner.js";

// ========================================
// TEST FIXTURES
// ========================================

const files: MigrationFile[] = [
    {
        filename: "001_initial_schema.sql",
        checksum: "a".repeat(64)
    },
    {
        filename: "002_ticket_encryption.sql",
        checksum: "b".repeat(64)
    },
    {
        filename: "003_scan_audit_logging.sql",
        checksum: "c".repeat(64)
    },
    {
        filename: "004_performance_indexes.sql",
        checksum: "d".repeat(64)
    }
];

const history: MigrationHistoryRecord[] = [
    {
        filename: "001_initial_schema.sql",
        checksum: "a".repeat(64),
        status: "BASELINED"
    },
    {
        filename: "002_ticket_encryption.sql",
        checksum: "b".repeat(64),
        status: "BASELINED"
    },
    {
        filename: "003_scan_audit_logging.sql",
        checksum: "c".repeat(64),
        status: "SUPERSEDED"
    },
    {
        filename: "004_performance_indexes.sql",
        checksum: "d".repeat(64),
        status: "BASELINED"
    }
];

// ========================================
// TEST SUITE
// ========================================

test(
    "CrowdGate Migration Planner Tests",
    async (t) => {

        await t.test(
            "All four existing migrations are recognized",
            () => {

                const plan = createMigrationPlan(
                    files,
                    history
                );

                assert.equal(plan.length, 4);
            }
        );

        await t.test(
            "Baselined migrations are skipped",
            () => {

                const plan = createMigrationPlan(
                    files,
                    history
                );

                assert.equal(
                    plan[0].action,
                    "SKIP"
                );

                assert.equal(
                    plan[1].action,
                    "SKIP"
                );

                assert.equal(
                    plan[3].action,
                    "SKIP"
                );
            }
        );

        await t.test(
            "Migration 003 is recognized as superseded",
            () => {

                const plan = createMigrationPlan(
                    files,
                    history
                );

                assert.equal(
                    plan[2].action,
                    "SUPERSEDED"
                );
            }
        );

        await t.test(
            "No migrations are pending",
            () => {

                const plan = createMigrationPlan(
                    files,
                    history
                );

                assert.equal(
                    plan.filter(
                        (item) =>
                            item.action === "PENDING"
                    ).length,
                    0
                );
            }
        );

        await t.test(
            "New migrations are marked pending",
            () => {

                const newFiles: MigrationFile[] = [
                    ...files,
                    {
                        filename:
                            "005_future_migration.sql",
                        checksum: "e".repeat(64)
                    }
                ];

                const plan = createMigrationPlan(
                    newFiles,
                    history
                );

                assert.equal(
                    plan[4].action,
                    "PENDING"
                );
            }
        );

        await t.test(
            "Modified migration checksum is rejected",
            () => {

                const modified: MigrationFile[] =
                    files.map(
                        (file) => ({ ...file })
                    );

                modified[0].checksum =
                    "f".repeat(64);

                assert.throws(
                    () => createMigrationPlan(
                        modified,
                        history
                    ),
                    /CHECKSUM MISMATCH/
                );
            }
        );

        await t.test(
            "Missing historical migration file is rejected",
            () => {

                assert.throws(
                    () => createMigrationPlan(
                        files.slice(1),
                        history
                    ),
                    /Recorded migration file is missing/
                );
            }
        );

        await t.test(
            "Legacy Migration 003 is never automatically pending",
            () => {

                const without003 =
                    history.filter(
                        (record) =>
                            record.filename !==
                            "003_scan_audit_logging.sql"
                    );

                const plan = createMigrationPlan(
                    files,
                    without003
                );

                assert.equal(
                    plan[2].action,
                    "SUPERSEDED"
                );
            }
        );

    }
);