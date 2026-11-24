import "dotenv/config";

import { SignJWT, jwtVerify } from "jose";

const secret = process.env.JWT_SECRET;

if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error(
        "JWT_SECRET must contain at least 32 bytes"
    );
}

const secretKey = new TextEncoder().encode(secret);

export async function generateAccessToken(
    userId: string
): Promise<string> {

    return new SignJWT({})
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(userId)
        .setIssuer("crowdgate-api")
        .setAudience("crowdgate-client")
        .setIssuedAt()
        .setExpirationTime("15m")
        .sign(secretKey);
}
export async function verifyAccessToken(token: string) {

    const { payload } = await jwtVerify(token, secretKey, {
        algorithms: ["HS256"],
        issuer: "crowdgate-api",
        audience: "crowdgate-client"
    });

    if (!payload.sub || !/^\d+$/.test(payload.sub)) {
        throw new Error("Invalid token subject");
    }

    return payload.sub;
}