# CrowdGate — System Architecture

## 1. Architecture Overview

CrowdGate follows a Client–Server Architecture consisting of an Android application, a Node.js backend, a PostgreSQL database, and a React-based admin dashboard.

## 2. System Components

### Android Application

**Technology:** Kotlin + Jetpack Compose

Responsibilities:
- User authentication interface
- Event browsing and registration
- Digital QR ticket display
- QR ticket scanning
- Ticket verification results
- REST API integration

### Backend Server

**Technology:** Node.js + Express.js

Responsibilities:
- Authentication and authorization
- Event management
- Ticket generation
- Ticket verification
- Duplicate entry prevention
- Gate management
- Attendance reporting
- Real-time event updates

### Database

**Technology:** PostgreSQL

Responsibilities:
- Store user accounts
- Store event records
- Manage tickets and ticket statuses
- Maintain gate information
- Store staff assignments
- Record ticket verification history

### Admin Dashboard

**Technology:** React.js

Responsibilities:
- Event creation and management
- Entry gate configuration
- Security staff assignment
- Real-time attendance monitoring
- Scan history and reporting

## 3. Communication Architecture

Android and React communicate with the Node.js backend using HTTPS and REST APIs.

The backend communicates with PostgreSQL to read and modify application data.

Socket.IO will provide real-time updates to the organizer dashboard.

## 4. QR Ticket Verification Flow

1. Security staff scan a QR ticket.
2. Android extracts the QR token.
3. Android sends the token to the backend.
4. Backend authenticates the staff member.
5. Backend checks event and gate permissions.
6. Backend validates the ticket.
7. PostgreSQL atomically marks the valid ticket as used.
8. Backend records the verification attempt.
9. Backend returns the verification result.
10. Android displays approval or rejection.
11. Successful admissions update attendance statistics.

## 5. Security Architecture

- JWT-based authentication
- Role-based authorization
- HTTPS communication
- Secure QR token generation
- Input validation
- Atomic database transactions
- Scan audit logging
- Restricted database access

## 6. Design Principles

- Separation of concerns
- Modular backend development
- MVVM architecture for Android
- Secure API communication
- Database consistency
- Maintainable and testable code

## 7. Future Improvements

- Offline QR scanning
- Background synchronization
- Advanced analytics
- Monitoring and performance optimization
- Additional crowd management capabilities