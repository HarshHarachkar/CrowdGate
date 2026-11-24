import {
    createEvent
} from "../repositories/event.repository.js";

import type {
    CreateEventInput
} from "../validators/event.validator.js";

export async function createNewEvent(
    data: CreateEventInput,
    organizerId: string
) {

    const event = await createEvent(
        data,
        organizerId
    );

    return event;
}