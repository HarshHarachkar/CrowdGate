import test from "node:test";

import assert from "node:assert/strict";

import {
    SignJWT,
    jwtVerify,
    decodeProtectedHeader
} from "jose";

import {
    generateAccessToken,
    verifyAccessToken
} from "../src/config/jwt.js";

// ========================================
// TEST CONFIGURATION
// ========================================

const secret = process.env.JWT_SECRET;

if (!secret) {
    throw new Error(
        "JWT_SECRET missing from test environment"
    );
}

const secretKey = new TextEncoder().encode(secret);

const ISSUER = "crowdgate-api";

const AUDIENCE = "crowdgate-client";

// ========================================
// TEST TOKEN HELPER
// ========================================

async function createTestToken(options: {

    subject?: string;

    issuer?: string;

    audience?: string;

    expiresIn?: string;

    includeExpiration?: boolean;

    includeIssuedAt?: boolean;

} = {}): Promise<string> {

    let jwt = new SignJWT({})

        .setProtectedHeader({
            alg: "HS256",
            typ: "JWT"
        })

        .setSubject(options.subject ?? "123")

        .setIssuer(options.issuer ?? ISSUER)

        .setAudience(options.audience ?? AUDIENCE);

    if (options.includeIssuedAt !== false) {
        jwt = jwt.setIssuedAt();
    }

    if (options.includeExpiration !== false) {
        jwt = jwt.setExpirationTime(
            options.expiresIn ?? "15m"
        );
    }

    return jwt.sign(secretKey);
}

// ========================================
// JWT SECURITY TEST SUITE
// ========================================

test(
    "CrowdGate JWT Security Tests",
    async (t) => {

        // ====================================
        // TEST 1: VALID TOKEN
        // ====================================

        await t.test(
            "Valid access token is accepted",
            async () => {

                const token =
                    await generateAccessToken("123");

                const userId =
                    await verifyAccessToken(token);

                assert.equal(userId, "123");
            }
        );

        // ====================================
        // TEST 2: HS256 ALGORITHM
        // ====================================

        await t.test(
            "Access token uses HS256",
            async () => {

                const token =
                    await generateAccessToken("123");

                const header =
                    decodeProtectedHeader(token);

                assert.equal(
                    header.alg,
                    "HS256"
                );

                assert.equal(
                    header.typ,
                    "JWT"
                );
            }
        );

        // ====================================
        // TEST 3: TOKEN EXPIRATION
        // ====================================

        await t.test(
            "Access token expires after 15 minutes",
            async () => {

                const token =
                    await generateAccessToken("123");

                const { payload } = await jwtVerify(
                    token,
                    secretKey,
                    {
                        algorithms: ["HS256"]
                    }
                );

                assert.ok(payload.iat);

                assert.ok(payload.exp);

                assert.equal(
                    payload.exp - payload.iat,
                    900
                );
            }
        );

        // ====================================
        // TEST 4: EXPIRED TOKEN
        // ====================================

        await t.test(
            "Expired access token is rejected",
            async () => {

                const token = await createTestToken({
                    expiresIn: "-1h"
                });

                await assert.rejects(
                    verifyAccessToken(token)
                );
            }
        );

        // ====================================
        // TEST 5: MISSING EXPIRATION
        // ====================================

        await t.test(
            "Token without expiration is rejected",
            async () => {

                const token = await createTestToken({
                    includeExpiration: false
                });

                await assert.rejects(
                    verifyAccessToken(token)
                );
            }
        );

        // ====================================
        // TEST 6: WRONG ISSUER
        // ====================================

        await t.test(
            "Token with incorrect issuer is rejected",
            async () => {

                const token = await createTestToken({
                    issuer: "unknown-api"
                });

                await assert.rejects(
                    verifyAccessToken(token)
                );
            }
        );

        // ====================================
        // TEST 7: WRONG AUDIENCE
        // ====================================

        await t.test(
            "Token with incorrect audience is rejected",
            async () => {

                const token = await createTestToken({
                    audience: "unknown-client"
                });

                await assert.rejects(
                    verifyAccessToken(token)
                );
            }
        );

        // ====================================
        // TEST 8: INVALID SIGNATURE
        // ====================================

        await t.test(
            "Modified JWT signature is rejected",
            async () => {

                const token =
                    await generateAccessToken("123");

                const parts = token.split(".");

                assert.equal(parts.length, 3);

                // Replace the entire signature
                // instead of changing one character.

                parts[2] = "A".repeat(
                    parts[2].length
                );

                const tamperedToken =
                    parts.join(".");

                await assert.rejects(
                    verifyAccessToken(tamperedToken)
                );
            }
        );

        // ====================================
        // TEST 9: INVALID USER ID
        // ====================================

        await t.test(
            "Invalid PostgreSQL user IDs are rejected",
            async () => {

                await assert.rejects(
                    generateAccessToken("0")
                );

                await assert.rejects(
                    generateAccessToken("000123")
                );

                await assert.rejects(
                    generateAccessToken(
                        "999999999999999999999999"
                    )
                );
            }
        );

        // ====================================
        // TEST 10: INVALID SUBJECT
        // ====================================

        await t.test(
            "Token containing invalid subject is rejected",
            async () => {

                const token = await createTestToken({
                    subject: "999999999999999999999999"
                });

                await assert.rejects(
                    verifyAccessToken(token)
                );
            }
        );

    }
);