# Server-Based Subsystem Simulator Controller Over Serial Interface

## Overview

The **Server-Based Subsystem Simulator Controller Over Serial Interface** is a web-based system developed to control and monitor a subsystem simulator through a serial communication interface.

The system follows a server-client architecture in which a server hosts the web-based control interface, while a client-side bridge application provides communication between the web application and the subsystem hardware through a serial interface.

The system was designed for an environment where client systems may have restricted or no Internet access. To address different deployment constraints, two approaches were implemented:

- **v1.0 – Portable Bridge:** A self-contained bridge deployment approach designed to minimize software installation requirements on the client system.
- **v1.1 – Node.js Bridge:** A Node.js-based approach where Node.js is installed separately on the client system and used to execute the bridge application.

---

## System Architecture

```text
                    SERVER PC
                ┌─────────────────┐
                │  Web Interface  │
                │                 │
                │  Server         │
                │  Application    │
                └────────┬────────┘
                         │
                         │ LAN
                         │
                ┌────────▼────────┐
                │    CLIENT PC    │
                │                 │
                │ Bridge          │
                │ Application     │
                └────────┬────────┘
                         │
                         │ Serial
                         │
                ┌────────▼────────┐
                │    SUBSYSTEM    │
                │    SIMULATOR    │
                └─────────────────┘
````

---

## Key Features

* Web-based subsystem control and monitoring
* Server-client communication over a LAN
* Serial communication between the client bridge and subsystem
* Command transmission from the web interface
* Telemetry reception and display
* Telemetry logging and historical data access
* Manual and file-based command operation
* Client-side bridge application for serial communication
* Deployment for systems with restricted Internet access
* Two alternative bridge deployment approaches

---

## Deployment Approaches

### v1.0 – Portable Bridge

The first implementation was developed for environments where installing software on the client system may be restricted.

The bridge application was packaged together with the required runtime components so that the client system could run the bridge without requiring a separate Node.js installation.

The deployment flow is:

```text
Web Interface
      |
      v
Server Application
      |
      | LAN
      v
Client PC
      |
      v
Portable Bridge
      |
      | Serial
      v
Subsystem Simulator
```

The v1.0 implementation is located in:

```text
v1.0-portable-bridge/
```

---

### v1.1 – Node.js-Based Bridge

The second implementation uses Node.js as the runtime environment for the bridge application.

In this approach, Node.js is installed separately on the client system and the bridge application is executed using the Node.js runtime.

The deployment flow is:

```text
Web Interface
      |
      v
Server Application
      |
      | LAN
      v
Client PC
      |
      v
Node.js + bridge.js
      |
      | Serial
      v
Subsystem Simulator
```

The v1.1 implementation is located in:

```text
v1.1-nodejs-bridge/
```

---

## Why Two Approaches?

The target environment had limited Internet connectivity and restrictions on installing or downloading software directly on client systems.

Two deployment approaches were therefore developed to address different client-side software constraints.

### v1.0

Provides a portable deployment approach where the required runtime components are bundled with the bridge.

### v1.1

Uses a separately installed Node.js runtime and provides the bridge application as JavaScript source.

This allowed the same overall system to be deployed under different software and system constraints.

---

## Technologies Used

* JavaScript
* Node.js
* HTML
* CSS
* LAN-based client-server communication
* Serial communication
* SQL.js / WebAssembly
* Web-based user interface

---

## Project Structure

```text
server-subsystem-simulator/
│
├── docs/
│   └── user-manual.docx
│
├── v1.0-portable-bridge/
│   │
│   ├── client-bridge/
│   │   └── bridge.js
│   │
│   └── server/
│       ├── server-1_0.js
│       │
│       └── public/
│           ├── app-1_0.js
│           ├── index-1_0.htm
│           ├── logo1.png
│           ├── logo2.png
│           ├── sql-wasm.js
│           ├── sql-wasm.wasm
│           └── style-1_0.css
│
└── v1.1-nodejs-bridge/
    │
    ├── client-bridge/
    │   └── bridge.js
    │
    └── server/
        ├── server-1_1.js
        │
        └── public/
            ├── app-1_1.js
            ├── index-1_1.htm
            ├── logo1.png
            ├── logo2.png
            ├── sql-wasm.js
            ├── sql-wasm.wasm
            └── style-1_1.css
```

---

## How the System Works

1. The server application hosts the web-based subsystem control interface.
2. The client PC accesses the web application through the LAN.
3. Commands generated through the web interface are handled by the server-side application.
4. The client-side bridge provides the communication path between the application and the subsystem through the serial interface.
5. Telemetry received from the subsystem is forwarded through the communication path.
6. The web interface displays the received telemetry.
7. Telemetry and system information can be logged and accessed for historical analysis.

---

## Version Comparison

| Feature               | v1.0 – Portable Bridge     | v1.1 – Node.js Bridge                  |
| --------------------- | -------------------------- | -------------------------------------- |
| Bridge implementation | Portable deployment        | Node.js application                    |
| Node.js installation  | Not required separately    | Required                               |
| Client dependency     | Bundled runtime approach   | Separate Node.js runtime               |
| Bridge                | `bridge.js`                | `bridge.js`                            |
| Web interface         | Version-specific           | Version-specific                       |
| Target environment    | Restricted/offline systems | Systems where Node.js can be installed |

---

## Documentation

Additional project documentation and usage instructions are available in:

```text
docs/user-manual.docx
```

---

## Future Improvements

* Automated dependency and environment setup
* Improved cross-platform deployment
* Automated bridge configuration
* Enhanced connection and error handling
* Improved telemetry visualization
* Additional telemetry analysis and reporting
* Centralized configuration management

````
