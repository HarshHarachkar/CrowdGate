import {
    createGatePermission,
    getGatePermissions
} from "../repositories/gatePermission.repository.js";

import type {
    CreateGatePermissionInput
} from "../validators/gatePermission.validator.js";


export async function createNewGatePermission(
    eventId: string,
    organizerId: string,
    data: CreateGatePermissionInput
) {

    return createGatePermission(
        eventId,
        organizerId,
        data.categoryId,
        data.gateId
    );
}


export async function listGatePermissions(
    eventId: string,
    organizerId: string
) {

    return getGatePermissions(
        eventId,
        organizerId
    );
}