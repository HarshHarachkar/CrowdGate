import "dotenv/config";

import {
    randomBytes,
    createCipheriv,
    createDecipheriv
} from "node:crypto";

const keyHex = process.env.TICKET_ENCRYPTION_KEY;

if (!keyHex || !/^[0-9a-fA-F]{64}$/.test(keyHex)) {
    throw new Error(
        "TICKET_ENCRYPTION_KEY must be 64 hexadecimal characters"
    );
}

const encryptionKey = Buffer.from(keyHex, "hex");

export interface EncryptedToken {
    ciphertext: string;
    iv: string;
    authTag: string;
}

export function encryptTicketToken(
    token: string
): EncryptedToken {

    const iv = randomBytes(12);

    const cipher = createCipheriv(
        "aes-256-gcm",
        encryptionKey,
        iv,
        { authTagLength: 16 }
    );

    const encrypted = Buffer.concat([
        cipher.update(token, "utf8"),
        cipher.final()
    ]);

    return {
        ciphertext: encrypted.toString("hex"),
        iv: iv.toString("hex"),
        authTag: cipher.getAuthTag().toString("hex")
    };
}

export function decryptTicketToken(
    encrypted: EncryptedToken
): string {

    const iv = Buffer.from(encrypted.iv, "hex");

    const authTag = Buffer.from(
        encrypted.authTag,
        "hex"
    );

    const decipher = createDecipheriv(
        "aes-256-gcm",
        encryptionKey,
        iv,
        { authTagLength: 16 }
    );

    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
        decipher.update(
            Buffer.from(encrypted.ciphertext, "hex")
        ),
        decipher.final()
    ]);

    return decrypted.toString("utf8");
}