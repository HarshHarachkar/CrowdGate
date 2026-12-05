import type { PoolClient } from "pg";

// Allowed results from the original database schema
export type ScanResult =
    | "APPROVED"
    | "ALREADY_USED"
    | "INVALID"
    | "CANCELLED"
    | "WRONG_GATE"
    | "UNAUTHORIZED"
    | "EXPIRED";

// Information required to create a scan log
export interface ScanLogInput {

    ticketId: string | null;

    eventId: string;

    gateId: string;

    staffId: string;

    result: ScanResult;

    failureReason: string | null;
}

// Insert a scan audit record
export async function insertScanLog(
    client: PoolClient,
    data: ScanLogInput
): Promise<void> {

    const query = `
        INSERT INTO scan_logs (
            ticket_id,
            event_id,
            gate_id,
            staff_id,
            result,
            failure_reason
        )
        VALUES ($1, $2, $3, $4, $5, $6)
    `;

    const values = [
        data.ticketId,
        data.eventId,
        data.gateId,
        data.staffId,
        data.result,
        data.failureReason
    ];

    await client.query(query, values);
}