# Blinkut — Flash Sale Backend System

A scalable flash sale backend designed to handle high-demand product sales through virtual queue management, controlled customer admission, inventory reservation, and event-driven processing.

Blinkut demonstrates practical backend engineering concepts including concurrency control, distributed systems, transactional inventory management, asynchronous messaging, and system monitoring.

## Overview

Flash sales create sudden traffic spikes and intense competition for limited inventory. Blinkut addresses these challenges by introducing a virtual waiting queue, controlled admission, and time-bound stock reservations to prevent uncontrolled inventory access.

The project includes a backend API, supporting infrastructure, and a React-based frontend to demonstrate the flash sale workflow.

## Key Features

- **Virtual Queue Management** — Redis-based customer queue with controlled admission.
- **Admission Control** — Limits the number of active flash sale customers.
- **Inventory Reservation** — Transactional stock reservation to prevent overselling.
- **Reservation Expiry** — Automatically releases reserved stock when the reservation expires.
- **Event-Driven Architecture** — RabbitMQ-based asynchronous event processing.
- **Database Persistence** — PostgreSQL for inventory, reservations, and application data.
- **Checkout Workflow** — Checkout and mock payment processing.
- **Notifications** — Event-driven notification handling.
- **Read Model** — Separate product availability read model.
- **Monitoring & Alerts** — API metrics and system alert endpoints.
- **Frontend Dashboard** — React interface for interacting with the flash sale.
- **Load Testing** — Performance testing with k6.

## Technology Stack

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime |
| TypeScript | Type-safe backend development |
| Express.js | REST API framework |
| PostgreSQL | Persistent data storage |
| Redis | Queue management and fast state operations |
| RabbitMQ | Asynchronous messaging |
| React | Frontend user interface |
| Vite | Frontend development and build tooling |
| Docker | Infrastructure setup |
| k6 | Load and performance testing |

## System Architecture

```text
                 React Frontend
                       |
                       v
                Express REST API
                       |
             +---------+---------+
             |         |         |
             v         v         v
        PostgreSQL    Redis    RabbitMQ
             |         |         |
             v         v         v
       Inventory    Virtual   Event Consumer
       Reservation   Queue    & Notifications
             |
             v
       Reservation
       Expiry Logic
```

## Flash Sale Workflow

1. A customer joins the flash sale.
2. The system checks queue capacity.
3. Customers are admitted when an active slot becomes available.
4. An admitted customer requests a stock reservation.
5. The inventory service performs a transactional stock update.
6. A reservation is created with a limited validity period.
7. If the reservation expires, stock is automatically restored.
8. Queue slots are released and waiting customers are promoted.
9. Events are processed asynchronously through RabbitMQ.

## Project Structure

```text
blinkut-flash-sale/
│
├── Frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── style.css
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── src/
│   ├── catalog/
│   ├── checkout/
│   ├── database/
│   ├── flashsale/
│   ├── inventory/
│   ├── messaging/
│   ├── monitoring/
│   ├── notifications/
│   ├── payment/
│   ├── readmodel/
│   └── server.ts
│
├── test/
├── tests/
├── docker-compose.yml
├── package.json
├── package-lock.json
├── tsconfig.json
└── README.md
```

## Getting Started

### Prerequisites

- Node.js and npm
- Docker Desktop
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/blinkut-flash-sale.git
cd blinkut-flash-sale
```

Replace `YOUR_USERNAME` with your GitHub username.

### 2. Install Backend Dependencies

```bash
npm install
```

### 3. Start Infrastructure

```bash
docker compose up -d
```

This starts the infrastructure services configured in Docker Compose.

### 4. Configure Environment Variables

Create a `.env` file in the project root and configure the required application, PostgreSQL, Redis, and RabbitMQ connection settings.

Use `.env.example` as a reference if available.

**Never commit credentials, secrets, or your `.env` file to GitHub.**

### 5. Start the Backend

```bash
npm run dev
```

Backend API:

```text
http://localhost:3000
```

Health endpoint:

```text
http://localhost:3000/health
```

### 6. Start the Frontend

Open a separate terminal:

```bash
cd Frontend
npm install
npm run dev
```

Frontend:

```text
http://localhost:5173
```

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Backend health check |
| GET | `/metrics` | Application metrics |
| GET | `/api/alerts` | System alerts |
| GET | `/api/notifications` | Notifications |
| GET | `/api/catalog/stores/:storeId/products` | Product catalog |
| POST | `/api/flashsale/join` | Join flash sale queue |
| GET | `/api/flashsale/status/:queueToken` | Check queue status |
| POST | `/api/flashsale/complete/:queueToken` | Complete queue session |
| GET | `/api/flashsale/stats` | Queue statistics |
| GET | `/api/readmodel/:storeId/:productId` | Product read model |

## Testing

Run TypeScript validation:

```bash
npx tsc --noEmit
```

The repository includes flash sale test files and a load testing setup.

## Engineering Concepts Demonstrated

- REST API design
- Queue-based traffic management
- Concurrency control
- Inventory consistency
- Transactional database operations
- Reservation lifecycle management
- Event-driven architecture
- Asynchronous message processing
- Distributed infrastructure
- Backend monitoring
- Performance and load testing

## Future Improvements

- Authentication and customer identity management
- Production-grade payment gateway integration
- Distributed reservation expiry workers
- Improved observability and tracing
- Cloud deployment and horizontal scaling
- Automated CI/CD pipeline
- Enhanced fault tolerance and recovery mechanisms

## Disclaimer

Blinkut is an educational and portfolio project intended to demonstrate backend architecture and distributed system concepts. It is not a production-ready e-commerce or payment platform.

## Author

**Akshay Verma**

Backend Engineering | Distributed Systems | Full-Stack Development
