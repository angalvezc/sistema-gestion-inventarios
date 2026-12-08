---
version: 1
slug: "frontend-src-app-jsx"
primary_target: "frontend/src/App.jsx"
related_targets: []
---

# Frontend app shell (StockFlow Inventarios)

Scope: React SPA shell (login, navigation by role, top bar, home, 403/404) that every module screen inherits. Mode: Operate.
Audience: admins, warehouse operators (tablet in warehouse) and auditors. Task: reach the module for their job, see stock and pending orders at a glance.
Constraints: Spanish UI; standard web controls; works on desktop and tablet; only talks to the API Gateway.

## Direction contract

THESIS: Nothing disappears, it is voided. Every document of the inventory (order, movement, return, Kardex entry) is a coupon with a tabbed head and a stub; states are stamped on the stub and never hide data. Refuses the anonymous grey SaaS card grid.

OWN-WORLD: Carrier navy #1B2A4A rail and coupon tabs, white coupon stock on a cool #E9ECF2 ground, carbon purple #5B3E8C for every filled figure (quantities, totals, codes), red #C8102E reserved for ANULADA and critical. Barlow body, Barlow Condensed tracked caps for tabs and stamps. Perforated dashed stub edge with punched half-circles.

STORY: The user sees where stock stands per warehouse, what needs attention (low stock) and which documents are in flight, then jumps to the module that acts on it.

FIRST VIEWPORT: Navy rail left (brand, grouped modules filtered by role, user + role badge at bottom). Main: title + search + primary actions top right; row of warehouse coupons BOD-A Manizales / BOD-B Medellín with big carbon numerals and a stock-alert coupon; below, stock table coupon and a stack of recent purchase-order coupons with stamped stubs. Login: one large boarding-pass coupon centred, form in the body, stub shows the two warehouses.

FORM: Jet-age ticket wallet (challenger vernacular-ephemera-jet-age-ticket-wallet), chosen by user over the assigned Carta Topográfica. seed:d2d44039c5db9b8d. Signature move: rubber-stamp states on coupon stubs; stamp lands with a short press animation once.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
