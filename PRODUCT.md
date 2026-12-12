# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

StockFlow Solutions S.A.S., an electronics distributor with two warehouses (Manizales and Medellín). Three roles, enforced by the API Gateway:

- **ADMIN**: manages users, catalog, suppliers and purchase orders; sees everything.
- **WAREHOUSE_OPERATOR** (bodeguero): registers stock entries/exits, transfers between warehouses, receives purchase orders and registers returns.
- **AUDITOR**: reads the Kardex (immutable movement history), verifies its integrity and reviews metrics.

Used from desktop/laptop in the office and from tablets inside the warehouses (confirmed by the team). Both must work well.

## Product Purpose

Replace manual, spreadsheet-based inventory control with a single system that keeps real-time stock per warehouse, a traceable purchase cycle and an audit trail that cannot be altered. Success: no negative stock, every movement traceable in the Kardex, stock visible per warehouse at a glance.

## Positioning

University project (Ingeniería de Software II, Universidad Nacional) built as microservices behind an own API Gateway. The interface is a React SPA that only talks to the gateway.

## Operating Context

- Workflows: login → role-filtered navigation; catalog (products, categories, SKU, barcode); stock per warehouse with low-stock alerts; movements and transfers; suppliers (NIT); purchase orders (create, approve, receive, cancel); returns (RESTOCK / DAMAGED); Kardex with filters and hash-chain verification; dashboard metrics.
- Demo in front of professor/jury on 2026-12-12.

## Capabilities and Constraints

- Stack: React + React Router built with Vite, plain JavaScript. No component libraries without the team's approval.
- All requests go through `/api/v1/...` on the API Gateway (JWT HS256, access + rotating refresh token).
- Spanish UI. Colombian context (NIT, COP).

## Brand Commitments

No existing logo or brand colors; the identity is delegated to design. Company name: StockFlow Solutions S.A.S.

## Evidence on Hand

Real domain docs in `docs/Entrega1`, `docs/Entrega2`, OpenAPI contracts in `docs/openapi/`. No customers, testimonials or metrics to show beyond what the system itself produces.

## Product Principles

1. Stock truth first: quantities and warehouses must be readable at a glance.
2. Every action is traceable; the UI never hides who did what.
3. Show each role only what it can do.
4. Fast to operate on a tablet standing in a warehouse, not only on a desk.
