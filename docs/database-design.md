# CrowdGate — Database Design

## Database Information

**Database Name:** crowdgate_db

**Database System:** PostgreSQL

**Database Type:** Relational

## Core Tables

### 1. users
- id (PK)
- full_name
- email (UNIQUE)
- password_hash
- role
- created_at

### 2. events
- id (PK)
- organizer_id (FK → users.id)
- title
- description
- venue
- starts_at
- ends_at
- capacity
- status
- created_at

### 3. ticket_categories
- id (PK)
- event_id (FK → events.id)
- name
- quota

### 4. tickets
- id (PK)
- event_id (FK → events.id)
- attendee_id (FK → users.id)
- category_id (FK → ticket_categories.id)
- token_hash (UNIQUE)
- status
- issued_at
- used_at
- used_gate_id (FK → gates.id)

### 5. gates
- id (PK)
- event_id (FK → events.id)
- name
- is_active

### 6. staff_assignments
- id (PK)
- staff_id (FK → users.id)
- event_id (FK → events.id)
- gate_id (FK → gates.id)
- is_active

### 7. ticket_gate_permissions
- id (PK)
- category_id (FK → ticket_categories.id)
- gate_id (FK → gates.id)

### 8. scan_logs
- id (PK)
- ticket_id (Nullable FK → tickets.id)
- event_id (FK → events.id)
- gate_id (FK → gates.id)
- staff_id (FK → users.id)
- result
- scanned_at
- failure_reason

## Database Relationships

- One organizer can create multiple events.
- One event can have multiple gates.
- One event can have multiple ticket categories.
- One event can issue multiple tickets.
- One attendee can own multiple tickets.
- One ticket category can contain multiple tickets.
- One security staff member can have multiple gate assignments.
- One gate can have multiple assigned staff members.
- Ticket categories and gates have a many-to-many relationship.
- One ticket can have multiple scan attempts.
- Each scan attempt belongs to an event and a gate.

## Important Database Rules

1. Email addresses must be unique.
2. QR ticket tokens must be unpredictable.
3. Only token hashes are stored in the database.
4. Each QR token hash must be unique.
5. A single-use ticket can only be successfully consumed once.
6. Successful ticket verification must use an atomic database operation.
7. Scan logs must record both successful and rejected attempts.
8. Only authorized staff may verify tickets.
9. Gate assignments and ticket categories must belong to the correct event.
10. Event and ticket capacity limits must be enforced by the backend using transaction-safe logic.

## Development Notes

This document describes the initial logical database schema.

During implementation, PostgreSQL constraints, indexes, unique combinations, and transactions will be added to enforce data integrity.

We will also review redundant relationships and apply composite constraints where necessary.