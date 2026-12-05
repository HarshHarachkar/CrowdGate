    import {
        createEvent,
        getPublishedEvents,
        getOrganizerEvents,
        getPublishedEventById,
        findOwnedEvent,
        updateDraftEvent,
        publishDraftEvent,
        cancelExistingEvent
    } from "../repositories/event.repository.js";

    import type {
        UpdateEventInput
    } from "../validators/event.validator.js";

    import type {
        CreateEventInput
    } from "../validators/event.validator.js";

    export async function createNewEvent(
        data: CreateEventInput,
        organizerId: string
    ) {
        return createEvent(data, organizerId);
    }

    export async function listPublishedEvents() {
        return getPublishedEvents();
    }

    export async function listOrganizerEvents(
        organizerId: string
    ) {
        return getOrganizerEvents(organizerId);
    }

    export async function findPublishedEvent(
        eventId: string
    ) {
        return getPublishedEventById(eventId);
    }
    export async function findOrganizerEvent(
        eventId: string,
        organizerId: string
    ) {
        return findOwnedEvent(eventId, organizerId);
    }

    export async function updateOrganizerEvent(
        eventId: string,
        organizerId: string,
        data: UpdateEventInput
    ) {
        return updateDraftEvent(
            eventId,
            organizerId,
            data
        );
    }

    export async function publishOrganizerEvent(
        eventId: string,
        organizerId: string
    ) {
        return publishDraftEvent(
            eventId,
            organizerId
        );
    }

    export async function cancelOrganizerEvent(
        eventId: string,
        organizerId: string
    ) {
        return cancelExistingEvent(
            eventId,
            organizerId
        );
    }