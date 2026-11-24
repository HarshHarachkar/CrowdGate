import { pool } from "../database/database.js";

export interface UserRecord {
    id: string;
    full_name: string;
    email: string;
    role: string;
}

export async function createUser(
    fullName: string,
    email: string,
    passwordHash: string
): Promise<UserRecord> {

    const query = `
        INSERT INTO users (
            full_name,
            email,
            password_hash,
            role
        )
        VALUES ($1, $2, $3, 'ATTENDEE')
        RETURNING id, full_name, email, role
    `;

    const values = [fullName, email, passwordHash];

    const result = await pool.query<UserRecord>(
        query,
        values
    );

    return result.rows[0];
}
export interface UserWithPassword {
    id: string;
    full_name: string;
    email: string;
    password_hash: string;
    role: string;
}

export async function findUserByEmail(
    email: string
): Promise<UserWithPassword | null> {

    const query = `
        SELECT
            id,
            full_name,
            email,
            password_hash,
            role
        FROM users
        WHERE email = $1
        LIMIT 1
    `;

    const result = await pool.query<UserWithPassword>(
        query,
        [email]
    );

    return result.rows[0] ?? null;
}
export async function findUserById(
    userId: string
): Promise<UserRecord | null> {

    const query = `
        SELECT
            id,
            full_name,
            email,
            role
        FROM users
        WHERE id = $1
        LIMIT 1
    `;

    const result = await pool.query<UserRecord>(
        query,
        [userId]
    );

    return result.rows[0] ?? null;
}