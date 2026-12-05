import test from "node:test";

import assert from "node:assert/strict";

import {
    loadConfig
} from "../src/config/env.js";

// ========================================
// VALID TEST CONFIGURATION
// ========================================

function validEnvironment(): NodeJS.ProcessEnv {

    return {
        NODE_ENV: "test",

        PORT: "3000",

        DB_HOST: "localhost",

        DB_PORT: "5432",

        DB_NAME: "crowdgate_test_db",

        DB_USER: "test_user",

        DB_PASSWORD: "test_password"
    };
}

// ========================================
// TEST 1
// ========================================

test(
    "Valid environment configuration is accepted",
    () => {

        const config = loadConfig(
            validEnvironment()
        );

        assert.equal(
            config.nodeEnv,
            "test"
        );

        assert.equal(
            config.port,
            3000
        );

        assert.equal(
            config.database.name,
            "crowdgate_test_db"
        );

    }
);

// ========================================
// TEST 2
// ========================================

test(
    "Missing database host is rejected",
    () => {

        const env = validEnvironment();

        delete env.DB_HOST;

        assert.throws(
            () => loadConfig(env),
            /Missing required environment variable: DB_HOST/
        );

    }
);

// ========================================
// TEST 3
// ========================================

test(
    "Missing database password is rejected",
    () => {

        const env = validEnvironment();

        delete env.DB_PASSWORD;

        assert.throws(
            () => loadConfig(env),
            /Missing required environment variable: DB_PASSWORD/
        );

    }
);

// ========================================
// TEST 4
// ========================================

test(
    "Invalid PostgreSQL port is rejected",
    () => {

        const env = validEnvironment();

        env.DB_PORT = "invalid";

        assert.throws(
            () => loadConfig(env),
            /DB_PORT must be a valid integer/
        );

    }
);

// ========================================
// TEST 5
// ========================================

test(
    "Invalid application port is rejected",
    () => {

        const env = validEnvironment();

        env.PORT = "70000";

        assert.throws(
            () => loadConfig(env),
            /PORT must be between 1 and 65535/
        );

    }
);

// ========================================
// TEST 6
// ========================================

test(
    "Test environment cannot use development DB",
    () => {

        const env = validEnvironment();

        env.DB_NAME = "crowdgate_db";

        assert.throws(
            () => loadConfig(env),
            /Test mode must use crowdgate_test_db/
        );

    }
);

// ========================================
// TEST 7
// ========================================

test(
    "Production cannot use test database",
    () => {

        const env = validEnvironment();

        env.NODE_ENV = "production";

        assert.throws(
            () => loadConfig(env),
            /Production cannot use crowdgate_test_db/
        );

    }
);

// ========================================
// TEST 8
// ========================================

test(
    "Unsupported NODE_ENV is rejected",
    () => {

        const env = validEnvironment();

        env.NODE_ENV = "unknown";

        assert.throws(
            () => loadConfig(env),
            /NODE_ENV must be development, test, or production/
        );

    }
);

// ========================================
// TEST 9
// ========================================

test(
    "Missing required database name is rejected",
    () => {

        const env = validEnvironment();

        delete env.DB_NAME;

        assert.throws(
            () => loadConfig(env),
            /Missing required environment variable: DB_NAME/
        );

    }
);

// ========================================
// TEST 10
// ========================================

test(
    "Valid development configuration is accepted",
    () => {

        const env = validEnvironment();

        env.NODE_ENV = "development";

        env.DB_NAME = "crowdgate_db";

        const config = loadConfig(env);

        assert.equal(
            config.nodeEnv,
            "development"
        );

        assert.equal(
            config.database.name,
            "crowdgate_db"
        );

    }
);