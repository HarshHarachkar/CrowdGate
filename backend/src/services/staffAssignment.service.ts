import {
    createStaffAssignment,
    getEventStaffAssignments,
    deactivateStaffAssignment,
    reactivateStaffAssignment
} from "../repositories/staffAssignment.repository.js";

import type {
    AssignStaffInput
} from "../validators/staffAssignment.validator.js";

export async function assignStaffToGate(
    eventId: string,
    organizerId: string,
    data: AssignStaffInput
) {

    return createStaffAssignment(
        eventId,
        organizerId,
        data.staffId,
        data.gateId
    );
}
export async function listStaffAssignments(
    eventId: string,
    organizerId: string
) {
    return getEventStaffAssignments(
        eventId,
        organizerId
    );
}
export async function disableStaffAssignment(
    eventId: string,
    assignmentId: string,
    organizerId: string
) {
    return deactivateStaffAssignment(
        eventId,
        assignmentId,
        organizerId
    );
}
export async function enableStaffAssignment(
    eventId: string,
    assignmentId: string,
    organizerId: string
) {
    return reactivateStaffAssignment(
        eventId,
        assignmentId,
        organizerId
    );
}
