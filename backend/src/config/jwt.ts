import "dotenv/config";

import {
    SignJWT,
    jwtVerify
} from "jose";

// ========================================
// JWT CONFIGURATION
// ========================================

const JWT_ISSUER = "crowdgate-api";

const JWT_AUDIENCE = "crowdgate-client";

const JWT_EXPIRATION = "15m";

const MAX_BIGINT = 9223372036854775807n;

// ========================================
// VALIDATE JWT SECRET
// ========================================

const secret = process.env.JWT_SECRET;

if (
    !secret ||
    Buffer.byteLength(secret, "utf8") < 32
) {
    throw new Error(
        "JWT_SECRET must contain at least 32 bytes"
    );
}

const secretKey = new TextEncoder().encode(
    secret
);

// ========================================
// VALIDATE USER ID
// ========================================

function isValidUserId(
    value: unknown
): value is string {

    if (typeof value !== "string") {
        return false;
    }

    if (!/^[1-9]\d*$/.test(value)) {
        return false;
    }

    try {
        return BigInt(value) <= MAX_BIGINT;
    } catch {
        return false;
    }
}

// ========================================
// GENERATE ACCESS TOKEN
// ========================================

export async function generateAccessToken(
    userId: string
): Promise<string> {

    if (!isValidUserId(userId)) {
        throw new Error("Invalid user ID");
    }

    return new SignJWT({})

        .setProtectedHeader({
            alg: "HS256",
            typ: "JWT"
        })

        .setSubject(userId)

        .setIssuer(JWT_ISSUER)

        .setAudience(JWT_AUDIENCE)

        .setIssuedAt()

        .setExpirationTime(JWT_EXPIRATION)

        .sign(secretKey);
}

// ========================================
// VERIFY ACCESS TOKEN
// ========================================

export async function verifyAccessToken(
    token: string
): Promise<string> {

    const { payload } = await jwtVerify(
        token,
        secretKey,
        {
            algorithms: ["HS256"],

            issuer: JWT_ISSUER,

            audience: JWT_AUDIENCE,

            typ: "JWT",

            requiredClaims: [
                "sub",
                "iat",
                "exp"
            ],

            maxTokenAge: JWT_EXPIRATION
        }
    );

    if (!isValidUserId(payload.sub)) {
        throw new Error(
            "Invalid token subject"
        );
    }

    return payload.sub;
}