import {
    createTicketCategory,
    getEventCategories
} from "../repositories/ticketCategory.repository.js";

import type {
    CreateCategoryInput
} from "../validators/ticketCategory.validator.js";


export async function createNewCategory(
    eventId: string,
    organizerId: string,
    data: CreateCategoryInput
) {

    return createTicketCategory(
        eventId,
        organizerId,
        data.name,
        data.quota
    );
}


export async function listEventCategories(
    eventId: string,
    organizerId: string
) {

    return getEventCategories(
        eventId,
        organizerId
    );
}