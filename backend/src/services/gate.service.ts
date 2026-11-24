import {
    createGate,
    getEventGates,
    updateGateName,
    updateGateStatus
} from "../repositories/gate.repository.js";

import type {
    CreateGateInput
} from "../validators/gate.validator.js";

export async function createNewGate(
    eventId: string,
    organizerId: string,
    data: CreateGateInput
) {

    return createGate(
        eventId,
        organizerId,
        data.name
    );
}
export async function listEventGates(
    eventId: string,
    organizerId: string
) {
    return getEventGates(eventId, organizerId);
}
export async function renameEventGate(
    eventId: string,
    gateId: string,
    organizerId: string,
    newName: string
) {
    return updateGateName(
        eventId,
        gateId,
        organizerId,
        newName
    );
}
export async function changeEventGateStatus(
    eventId: string,
    gateId: string,
    organizerId: string,
    isActive: boolean
) {
    return updateGateStatus(
        eventId,
        gateId,
        organizerId,
        isActive
    );
}