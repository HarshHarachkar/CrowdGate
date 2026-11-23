# CrowdGate
## Software Requirements Specification (SRS)

**Project Name:** CrowdGate – Smart Event Entry & Crowd Management System

**Project Type:** Full-Stack Android Application

**Version:** 1.0

### 1. Project Overview

CrowdGate is a smart event entry management system designed to simplify and secure event access through QR-code-based ticket verification. The system prevents duplicate admissions, manages multiple entry gates, and provides real-time attendance monitoring through a centralized admin dashboard.

### 2. Project Objectives

- Develop a secure Android application for attendees and security staff.
- Generate unique QR-code tickets for event registration.
- Prevent duplicate ticket usage through backend verification.
- Manage multiple event entry gates.
- Provide real-time attendance monitoring.
- Develop a scalable backend using Node.js and PostgreSQL.

### 3. User Roles

**Attendee**
- Register and log in.
- Browse available events.
- Register for events.
- View digital QR tickets.

**Security Staff**
- Log in securely.
- Access assigned events and gates.
- Scan attendee QR tickets.
- View ticket verification results.

**Event Organizer**
- Create and manage events.
- Configure entry gates.
- Assign security personnel.
- Monitor attendance statistics.
- Review ticket verification history.

### 4. Functional Requirements

- FR-01: User registration and authentication.
- FR-02: Event creation and management.
- FR-03: Attendee event registration.
- FR-04: Unique QR ticket generation.
- FR-05: QR ticket scanning.
- FR-06: Secure ticket verification and duplicate admission prevention.
- FR-07: Multi-gate management and staff assignment.
- FR-08: Real-time attendance monitoring.

### 5. Non-Functional Requirements

- Secure authentication and role-based authorization.
- Reliable database transactions.
- Protection against duplicate admissions during simultaneous scans.
- Responsive and user-friendly Android interface.
- Secure communication using HTTPS.
- Appropriate error handling and input validation.

### 6. Technology Stack

**Android:** Kotlin, Jetpack Compose, MVVM

**Backend:** Node.js, Express.js

**Database:** PostgreSQL

**Admin Dashboard:** React.js

**API Communication:** REST APIs, Retrofit

**Authentication:** JWT

**Real-Time Communication:** Socket.IO

**Version Control:** Git and GitHub

### 7. Future Enhancements

- Offline QR scanning with synchronization.
- Advanced attendance analytics.
- Payment integration.
- Additional crowd management features.

### 8. Project Success Criteria

Version 1.0 will be considered functionally complete when organizers can create events, attendees can obtain QR tickets, security staff can verify tickets, duplicate admissions are prevented under concurrent requests, and organizers can monitor successful check-ins.