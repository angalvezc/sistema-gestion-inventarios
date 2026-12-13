#!/usr/bin/env node
// Seeder integral e idempotente de LogiTech Solutions S.A.S.
// Pobla de forma coherente y organizada todos los módulos de la aplicación web
// pasando SIEMPRE por el API Gateway (/api/v1), de modo que:
//   - Las 6 bases de datos independientes quedan sincronizadas.
//   - Los eventos de RabbitMQ (Outbox) construyen el stock real y el Kardex.
//   - La cadena criptográfica SHA-256 del Kardex queda 100% íntegra y verificable.
//   - Si se ejecuta más de una vez, detecta los registros existentes y no los duplica.
//
// Uso directo desde la raíz del proyecto (Node 20+):
//   node scripts/seed.js
//
// Variables opcionales:
//   GATEWAY_URL        (por defecto http://localhost:8080/api/v1 o http://api-gateway:8080/api/v1 en Docker)
//   ADMIN_EMAIL        (si no se define, se lee de docker/.env)
//   ADMIN_PASSWORD     (si no se define, se lee de docker/.env)
//   SEED_USER_PASSWORD (contraseña para los usuarios creados, por defecto: Logitech2026*)

const fs = require('fs');
const path = require('path');
const {
  BOD_A,
  BOD_B,
  INITIAL_ADMIN_FULL_NAME,
  USERS,
  CATEGORIES,
  SUPPLIERS,
  PRODUCTS,
  PURCHASE_ORDERS,
  INITIAL_ENTRIES,
  THRESHOLDS,
  TRANSFERS,
  EXITS,
  RETURNS,
} = require('./seed/data');

// ---------------- Configuración y lectura de docker/.env ----------------

function loadDotEnvIfPresent() {
  const candidates = [
    path.resolve(__dirname, '..', 'docker', '.env'),
    path.resolve(process.cwd(), 'docker', '.env'),
  ];
  const envFile = candidates.find((p) => fs.existsSync(p));
  if (!envFile) return;

  const lines = fs.readFileSync(envFile, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadDotEnvIfPresent();

const IN_DOCKER = fs.existsSync('/.dockerenv');
const DEFAULT_GATEWAY = IN_DOCKER ? 'http://api-gateway:8080/api/v1' : 'http://localhost:8080/api/v1';
const API = (process.env.GATEWAY_URL || DEFAULT_GATEWAY).replace(/\/+$/, '');
const ADMIN_CREDS = {
  email: process.env.ADMIN_EMAIL || 'admin@logitech.com',
  password: process.env.ADMIN_PASSWORD,
};
const SEED_PASSWORD = process.env.SEED_USER_PASSWORD || 'Logitech2026*';

// ---------------- Utilidades HTTP y espera de eventos ----------------

async function call(method, endpoint, { token, body, query } = {}) {
  const url = new URL(API + endpoint);
  if (query) {
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    });
  }
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, ok: res.ok, body: json };
}

function must(res, expectedStatuses, action) {
  const allowed = Array.isArray(expectedStatuses) ? expectedStatuses : [expectedStatuses];
  if (!allowed.includes(res.status)) {
    const detail = typeof res.body === 'object' ? JSON.stringify(res.body) : String(res.body);
    throw new Error(`Error al ${action} (HTTP ${res.status}): ${detail}`);
  }
  return res.body;
}

async function fetchAllPages(endpoint, { token, query = {} } = {}) {
  const items = [];
  let page = 0;
  const size = 100;
  while (true) {
    const res = await call('GET', endpoint, { token, query: { ...query, page, size } });
    must(res, 200, `consultar ${endpoint} (página ${page})`);
    const content = res.body?.content || [];
    items.push(...content);
    const total = res.body?.totalElements ?? content.length;
    if (items.length >= total || content.length === 0) break;
    page += 1;
  }
  return items;
}

async function waitFor(fn, predicate, { timeoutMs = 15000, intervalMs = 250, label = 'condición asíncrona' } = {}) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeoutMs) {
    last = await fn();
    if (predicate(last)) return last;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Tiempo de espera agotado esperando ${label}`);
}

function section(num, title) {
  const bar = '─'.repeat(Math.max(4, 62 - title.length));
  console.log(`\n── ${num}. ${title} ${bar}`);
}

function logCreated(label) {
  console.log(`  ＋ Creado:   ${label}`);
}

function logSkipped(label) {
  console.log(`  · Existente: ${label}`);
}

function logAction(label) {
  console.log(`  ✓ Aplicado:  ${label}`);
}

function formatCOP(amount) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(amount || 0);
}

// ---------------- Pasos de carga coherente ----------------

async function checkGatewayReachable() {
  const healthUrl = API.replace(/\/api\/v1$/, '') + '/health/live';
  try {
    const res = await fetch(healthUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    throw new Error(
      `No se pudo conectar con el API Gateway en ${API} (${err.message}).\n` +
      '   Asegúrate de tener el entorno levantado (ej. docker compose -f docker/docker-compose.yml up -d)\n' +
      '   o indica GATEWAY_URL=http://<ip-o-host>/api/v1.',
    );
  }
}

async function login(email, password) {
  const res = await call('POST', '/auth/login', { body: { email, password } });
  if (res.status !== 200) return null;
  return res.body.accessToken;
}

async function seedUsers() {
  section(1, 'Usuarios, roles y credenciales por sede (RF01)');
  if (!ADMIN_CREDS.password) {
    throw new Error('Falta ADMIN_PASSWORD. Define docker/.env o la variable de entorno ADMIN_PASSWORD.');
  }

  const adminToken = await login(ADMIN_CREDS.email, ADMIN_CREDS.password);
  if (!adminToken) {
    throw new Error(`No fue posible iniciar sesión con el administrador inicial (${ADMIN_CREDS.email}). Verifica ADMIN_EMAIL y ADMIN_PASSWORD.`);
  }

  const existing = await fetchAllPages('/users', { token: adminToken });
  const byEmail = new Map(existing.map((u) => [u.email.toLowerCase(), u]));

  // Personalizar el nombre del administrador principal para el saludo en Inicio
  const initialAdmin = byEmail.get(ADMIN_CREDS.email.toLowerCase());
  if (initialAdmin && initialAdmin.fullName !== INITIAL_ADMIN_FULL_NAME) {
    await call('PUT', `/users/${initialAdmin.id}`, {
      token: adminToken,
      body: { fullName: INITIAL_ADMIN_FULL_NAME },
    });
    logAction(`Nombre de ${ADMIN_CREDS.email} actualizado a "${INITIAL_ADMIN_FULL_NAME}"`);
  }

  const tokens = { admin: adminToken };
  const usersByKey = { admin: initialAdmin };

  for (const u of USERS) {
    let record = byEmail.get(u.email.toLowerCase());
    if (!record) {
      const res = await call('POST', '/users', {
        token: adminToken,
        body: {
          email: u.email,
          password: SEED_PASSWORD,
          fullName: u.fullName,
          role: u.role,
        },
      });
      record = must(res, 201, `crear usuario ${u.email}`);
      byEmail.set(u.email.toLowerCase(), record);
      logCreated(`${u.fullName} <${u.email}> [${u.role}]`);
    } else {
      logSkipped(`${u.fullName} <${u.email}> [${u.role}]`);
      // Si el usuario estaba inactivo pero necesita operar durante el seeder, se asegura activo
      if (u.active && !record.active) {
        const res = await call('PUT', `/users/${record.id}`, { token: adminToken, body: { active: true } });
        record = must(res, 200, `reactivar usuario ${u.email}`);
      }
    }

    usersByKey[u.key] = record;

    if (u.loginOnSeed && u.active) {
      let tok = await login(u.email, SEED_PASSWORD);
      if (!tok) {
        // Si existía con otra contraseña, se alinea con SEED_PASSWORD para que las credenciales de prueba funcionen
        await call('PUT', `/users/${record.id}`, { token: adminToken, body: { password: SEED_PASSWORD, active: true } });
        tok = await login(u.email, SEED_PASSWORD);
      }
      if (tok) tokens[u.key] = tok;
    }
  }

  return { tokens, usersByKey };
}

async function seedCatalog(adminToken, suppliersByKey) {
  section(2, 'Categorías y catálogo tecnológico (RF02)');

  const catRes = await call('GET', '/categories', { token: adminToken });
  const existingCats = must(catRes, 200, 'listar categorías');
  const catByName = new Map(existingCats.map((c) => [c.name.toLowerCase(), c]));

  // Árbol de un nivel: primero las principales, luego sus subcategorías con parentId.
  // En una base existente se crean las que falten y se corrige padre o descripción.
  const ensureCategory = async (c, parent) => {
    const parentId = parent ? parent.id : null;
    const current = catByName.get(c.name.toLowerCase());
    if (!current) {
      const res = await call('POST', '/categories', {
        token: adminToken,
        body: { name: c.name, description: c.description, parentId },
      });
      const created = must(res, 201, `crear categoría ${c.name}`);
      catByName.set(c.name.toLowerCase(), created);
      logCreated(`Categoría "${parent ? `${parent.name} › ` : ''}${c.name}"`);
      return created;
    }
    if ((current.parentId ?? null) !== parentId || (current.description || '') !== c.description) {
      const res = await call('PUT', `/categories/${current.id}`, {
        token: adminToken,
        body: { name: c.name, description: c.description, parentId },
      });
      const updated = must(res, 200, `actualizar categoría ${c.name}`);
      catByName.set(c.name.toLowerCase(), updated);
      logAction(`Categoría "${parent ? `${parent.name} › ` : ''}${c.name}" actualizada`);
      return updated;
    }
    logSkipped(`Categoría "${c.name}"`);
    return current;
  };
  for (const c of CATEGORIES) {
    const parent = await ensureCategory(c, null);
    for (const child of c.children || []) await ensureCategory(child, parent);
  }

  const existingProducts = await fetchAllPages('/products', { token: adminToken, query: { active: 'all' } });
  const productsBySku = new Map(existingProducts.map((p) => [p.sku.toUpperCase(), p]));

  for (const p of PRODUCTS) {
    const category = catByName.get(p.category.toLowerCase());
    if (!category) throw new Error(`No se encontró la categoría "${p.category}" para ${p.sku}`);

    const supplier = p.supplier ? suppliersByKey[p.supplier] : null;
    if (p.supplier && !supplier) throw new Error(`Proveedor "${p.supplier}" no encontrado para ${p.sku}`);

    const existingProduct = productsBySku.get(p.sku.toUpperCase());
    // Bases sembradas antes del árbol: el producto está en la categoría principal.
    if (existingProduct && existingProduct.categoryId !== category.id) {
      await moveToCategory(adminToken, existingProduct, category);
      logAction(`${p.sku} · categoría: ${category.parentName ? `${category.parentName} › ` : ''}${category.name}`);
    }
    if (existingProduct) {
      // Bases sembradas antes de la Entrega 4: el producto existe pero sin proveedor.
      if (supplier && !existingProduct.supplierId) {
        await assignSupplier(adminToken, existingProduct, supplier);
        logAction(`${p.sku} · proveedor principal: ${supplier.businessName}`);
      } else {
        logSkipped(`${p.sku} · ${p.name}`);
      }
      continue;
    }

    // Todos se crean activos inicialmente para permitir órdenes históricas antes de dar de baja
    const res = await call('POST', '/products', {
      token: adminToken,
      body: {
        sku: p.sku,
        barcode: p.barcode,
        name: p.name,
        description: p.description,
        categoryId: category.id,
        basePrice: p.basePrice,
        unit: p.unit,
        specs: p.specs,
        supplierId: supplier ? supplier.id : undefined,
      },
    });
    const created = must(res, 201, `crear producto ${p.sku}`);
    productsBySku.set(p.sku.toUpperCase(), created);
    logCreated(`${p.sku} · ${p.name} (${formatCOP(p.basePrice)})`);
  }

  return { catByName, productsBySku };
}

async function seedSuppliers(adminToken) {
  section(3, 'Directorio de proveedores con NIT DIAN (RF08)');

  const existing = await fetchAllPages('/suppliers', { token: adminToken, query: { active: 'all' } });
  const byNit = new Map(existing.map((s) => [s.nit, s]));
  const suppliersByKey = {};

  for (const s of SUPPLIERS) {
    let record = byNit.get(s.nit);
    if (!record) {
      const res = await call('POST', '/suppliers', {
        token: adminToken,
        body: {
          nit: s.nit,
          businessName: s.businessName,
          email: s.email,
          phone: s.phone,
          address: s.address,
          paymentTerms: s.paymentTerms,
          leadTimeDays: s.leadTimeDays,
          contacts: s.contacts,
        },
      });
      record = must(res, 201, `crear proveedor ${s.businessName}`);
      byNit.set(s.nit, record);
      logCreated(`${s.businessName} (NIT ${s.nit})`);
    } else {
      logSkipped(`${s.businessName} (NIT ${s.nit})`);
    }
    suppliersByKey[s.key] = record;
  }

  return suppliersByKey;
}

// Asigna el proveedor principal a un producto ya existente. ms-products solo acepta
// proveedores activos: si es uno de los que el seed da de baja (paso 9), se reactiva
// un momento y el paso 9 lo vuelve a dar de baja, igual que con las órdenes históricas.
// Mueve un producto existente a su subcategoría (PUT completo; sin supplierId para
// conservar el proveedor que ya tenga).
async function moveToCategory(adminToken, product, category) {
  const detail = must(await call('GET', `/products/${product.id}`, { token: adminToken }), 200, `leer producto ${product.sku}`);
  must(
    await call('PUT', `/products/${product.id}`, {
      token: adminToken,
      body: {
        sku: detail.sku,
        barcode: detail.barcode,
        name: detail.name,
        description: detail.description || undefined,
        categoryId: category.id,
        basePrice: detail.basePrice,
        unit: detail.unit,
        specs: detail.specs || [],
      },
    }),
    200,
    `mover ${product.sku} a ${category.name}`,
  );
  product.categoryId = category.id;
}

async function assignSupplier(adminToken, product, supplier) {
  await ensureActiveForHistoricalOrder(adminToken, supplier, [], new Map());
  const detail = must(await call('GET', `/products/${product.id}`, { token: adminToken }), 200, `leer producto ${product.sku}`);
  must(
    await call('PUT', `/products/${product.id}`, {
      token: adminToken,
      body: {
        sku: detail.sku,
        barcode: detail.barcode,
        name: detail.name,
        description: detail.description || undefined,
        categoryId: detail.categoryId,
        basePrice: detail.basePrice,
        unit: detail.unit,
        specs: detail.specs || [],
        supplierId: supplier.id,
      },
    }),
    200,
    `asignar proveedor a ${product.sku}`,
  );
  product.supplierId = supplier.id;
}

function orderSignature(supplierId, destinationWarehouseId, items) {
  const normalized = [...items]
    .map((it) => `${it.sku.toUpperCase()}:${it.quantity}:${Math.round(Number(it.unitCost))}`)
    .sort()
    .join('|');
  return `${supplierId}::${destinationWarehouseId}::${normalized}`;
}

async function ensureActiveForHistoricalOrder(adminToken, supplier, orderItems, productsBySku) {
  if (!supplier.active) {
    const detail = must(await call('GET', `/suppliers/${supplier.id}`, { token: adminToken }), 200, 'leer proveedor inactivo');
    must(
      await call('PUT', `/suppliers/${supplier.id}`, {
        token: adminToken,
        body: {
          nit: detail.nit,
          businessName: detail.businessName,
          email: detail.email,
          phone: detail.phone || undefined,
          address: detail.address || undefined,
          paymentTerms: detail.paymentTerms,
          leadTimeDays: detail.leadTimeDays,
          active: true,
          contacts: (detail.contacts || []).map(({ name, role, email, phone }) => ({
            name,
            role: role || undefined,
            email: email || undefined,
            phone: phone || undefined,
          })),
        },
      }),
      200,
      `activar temporalmente proveedor ${supplier.businessName}`,
    );
    supplier.active = true;
  }

  for (const it of orderItems) {
    const prod = productsBySku.get(it.sku.toUpperCase());
    if (prod && !prod.active) {
      const detail = must(await call('GET', `/products/${prod.id}`, { token: adminToken }), 200, `leer producto ${prod.sku}`);
      must(
        await call('PUT', `/products/${prod.id}`, {
          token: adminToken,
          body: {
            sku: detail.sku,
            barcode: detail.barcode,
            name: detail.name,
            description: detail.description || undefined,
            categoryId: detail.categoryId,
            basePrice: detail.basePrice,
            unit: detail.unit,
            specs: detail.specs || [],
            active: true,
          },
        }),
        200,
        `activar temporalmente producto ${prod.sku}`,
      );
      prod.active = true;
    }
  }
}

async function seedPurchaseOrders(tokens, suppliersByKey, productsBySku) {
  section(4, 'Órdenes de compra y recepción de mercancía (RF09, RF10)');
  const adminToken = tokens.admin;

  const existingOrders = await fetchAllPages('/purchases/orders', { token: adminToken });
  const existingBySig = new Map();
  for (const summary of existingOrders) {
    const detail = must(
      await call('GET', `/purchases/orders/${summary.id}`, { token: adminToken }),
      200,
      `consultar detalle de ${summary.orderNumber}`,
    );
    const sig = orderSignature(
      detail.supplierId,
      detail.destinationWarehouseId,
      (detail.items || []).map((i) => ({ sku: i.sku, quantity: i.quantity, unitCost: i.unitCost })),
    );
    existingBySig.set(sig, detail);
  }

  for (const plan of PURCHASE_ORDERS) {
    const supplier = suppliersByKey[plan.supplierKey];
    if (!supplier) throw new Error(`Proveedor "${plan.supplierKey}" no encontrado para orden ${plan.key}`);

    const sig = orderSignature(supplier.id, plan.destinationWarehouseId, plan.items);
    let order = existingBySig.get(sig);

    if (!order) {
      await ensureActiveForHistoricalOrder(adminToken, supplier, plan.items, productsBySku);
      const creatorToken = tokens[plan.createdByKey] || adminToken;
      const itemsPayload = plan.items.map((it) => {
        const product = productsBySku.get(it.sku.toUpperCase());
        if (!product) throw new Error(`Producto ${it.sku} no encontrado en orden ${plan.key}`);
        return { productId: product.id, quantity: it.quantity, unitCost: it.unitCost };
      });

      const createdRes = await call('POST', '/purchases/orders', {
        token: creatorToken,
        body: {
          supplierId: supplier.id,
          destinationWarehouseId: plan.destinationWarehouseId,
          items: itemsPayload,
        },
      });
      order = must(createdRes, 201, `crear orden ${plan.key}`);
      logCreated(`${order.orderNumber} (${supplier.businessName}) → ${formatCOP(order.totalAmount)} [DRAFT]`);
    } else {
      logSkipped(`${order.orderNumber} (${supplier.businessName}) [${order.status}]`);
    }

    // Transiciones de estado hasta alcanzar targetStatus
    if (order.status === 'DRAFT' && (plan.targetStatus === 'APPROVED' || plan.targetStatus === 'RECEIVED')) {
      const approverToken = tokens[plan.approvedByKey] || adminToken;
      order = must(
        await call('POST', `/purchases/orders/${order.id}/approve`, { token: approverToken }),
        200,
        `aprobar orden ${order.orderNumber}`,
      );
      logAction(`${order.orderNumber} aprobada (DRAFT → APPROVED)`);
    }

    if (order.status === 'DRAFT' && plan.targetStatus === 'CANCELLED') {
      const cancellerToken = tokens[plan.cancelledByKey] || adminToken;
      order = must(
        await call('POST', `/purchases/orders/${order.id}/cancel`, { token: cancellerToken }),
        200,
        `anular orden ${order.orderNumber}`,
      );
      logAction(`${order.orderNumber} anulada (DRAFT → CANCELLED)`);
    }

    if (order.status === 'APPROVED' && plan.targetStatus === 'RECEIVED') {
      const receiverToken = tokens[plan.receivedByKey] || adminToken;
      order = must(
        await call('POST', `/purchases/orders/${order.id}/receive`, { token: receiverToken }),
        200,
        `recibir orden ${order.orderNumber}`,
      );

      // Esperar propagación RabbitMQ: ms-purchases -> ms-inventory-stock -> ms-returns-audit (Kardex)
      await waitFor(
        () => call('GET', '/audit/kardex', { token: adminToken, query: { reference: order.orderNumber, size: 50 } }),
        (res) => res.status === 200 && (res.body?.totalElements ?? 0) >= plan.items.length,
        { label: `ingreso en Kardex de ${order.orderNumber}` },
      );
      logAction(`${order.orderNumber} recibida en ${plan.destinationWarehouseId === BOD_A ? 'BOD-A Manizales' : 'BOD-B Medellín'} (${plan.items.length} referencias en Kardex)`);
    }
  }
}

async function loadKardexIndex(adminToken) {
  const entries = await fetchAllPages('/audit/kardex', { token: adminToken });
  const hasEntry = ({ type, sku, warehouseId, reference }) =>
    entries.some(
      (e) =>
        e.movementType === type &&
        (e.skuSnapshot || '').toUpperCase() === sku.toUpperCase() &&
        e.warehouseId === warehouseId &&
        (e.reference || '') === reference,
    );
  return { entries, hasEntry };
}

async function seedInitialEntriesAndThresholds(tokens, productsBySku) {
  section(5, 'Corte inicial de inventario y umbrales mínimos (RF04, RF06)');
  const adminToken = tokens.admin;
  const kardex = await loadKardexIndex(adminToken);

  for (const entry of INITIAL_ENTRIES) {
    const product = productsBySku.get(entry.sku.toUpperCase());
    if (!product) throw new Error(`Producto ${entry.sku} no encontrado`);

    if (kardex.hasEntry({ type: 'ENTRY', sku: entry.sku, warehouseId: entry.warehouseId, reference: entry.reference })) {
      logSkipped(`Entrada inicial ${entry.sku} en bodega ${entry.warehouseId}`);
      continue;
    }

    const actorToken = tokens[entry.actorKey] || adminToken;
    const res = await call('POST', '/stock/movements', {
      token: actorToken,
      body: {
        productId: product.id,
        warehouseId: entry.warehouseId,
        type: 'ENTRY',
        quantity: entry.quantity,
        reference: entry.reference,
      },
    });
    must(res, 201, `registrar entrada inicial de ${entry.sku}`);

    await waitFor(
      () => call('GET', '/audit/kardex', {
        token: adminToken,
        query: { productId: product.id, warehouseId: entry.warehouseId, type: 'ENTRY', reference: entry.reference, size: 5 },
      }),
      (r) => r.status === 200 && (r.body?.totalElements ?? 0) >= 1,
      { label: `Kardex de entrada inicial ${entry.sku}` },
    );
    logCreated(`+${entry.quantity} ${entry.sku} en ${entry.warehouseId === BOD_A ? 'BOD-A' : 'BOD-B'} (${entry.reference})`);
  }

  let thresholdsApplied = 0;
  for (const t of THRESHOLDS) {
    const product = productsBySku.get(t.sku.toUpperCase());
    if (!product) throw new Error(`Producto ${t.sku} no encontrado para umbral`);
    const res = await call('PUT', `/stock/${product.id}/min-threshold`, {
      token: adminToken,
      body: { warehouseId: t.warehouseId, minThreshold: t.minThreshold },
    });
    must(res, 200, `configurar mínimo de ${t.sku}`);
    thresholdsApplied += 1;
  }
  logAction(`${thresholdsApplied} umbrales mínimos de reposición configurados en Manizales y Medellín`);
}

async function seedTransfers(tokens, productsBySku) {
  section(6, 'Transferencias entre Manizales y Medellín (RF05)');
  const adminToken = tokens.admin;
  const kardex = await loadKardexIndex(adminToken);

  for (const tr of TRANSFERS) {
    const product = productsBySku.get(tr.sku.toUpperCase());
    if (!product) throw new Error(`Producto ${tr.sku} no encontrado para transferencia`);

    if (kardex.hasEntry({ type: 'TRANSFER_OUT', sku: tr.sku, warehouseId: tr.fromWarehouseId, reference: tr.reference })) {
      logSkipped(`${tr.reference} · ${tr.sku} (${tr.quantity} und)`);
      continue;
    }

    const actorToken = tokens[tr.actorKey] || adminToken;
    const res = await call('POST', '/stock/transfers', {
      token: actorToken,
      body: {
        productId: product.id,
        fromWarehouseId: tr.fromWarehouseId,
        toWarehouseId: tr.toWarehouseId,
        quantity: tr.quantity,
        reference: tr.reference,
      },
    });
    must(res, 201, `transferir ${tr.sku} (${tr.reference})`);

    await waitFor(
      () => call('GET', '/audit/kardex', { token: adminToken, query: { reference: tr.reference, size: 10 } }),
      (r) => r.status === 200 && (r.body?.totalElements ?? 0) >= 2,
      { label: `Kardex de transferencia ${tr.reference}` },
    );
    const fromLabel = tr.fromWarehouseId === BOD_A ? 'BOD-A Manizales' : 'BOD-B Medellín';
    const toLabel = tr.toWarehouseId === BOD_A ? 'BOD-A Manizales' : 'BOD-B Medellín';
    logCreated(`${tr.reference}: ${tr.quantity} und de ${tr.sku} (${fromLabel} → ${toLabel})`);
  }
}

async function seedExits(tokens, productsBySku) {
  section(7, 'Salidas por ventas corporativas y reemplazos (RF04, RF06)');
  const adminToken = tokens.admin;
  const kardex = await loadKardexIndex(adminToken);

  for (const ex of EXITS) {
    const product = productsBySku.get(ex.sku.toUpperCase());
    if (!product) throw new Error(`Producto ${ex.sku} no encontrado para salida`);

    if (kardex.hasEntry({ type: 'EXIT', sku: ex.sku, warehouseId: ex.warehouseId, reference: ex.reference })) {
      logSkipped(`${ex.reference} · ${ex.sku}`);
      continue;
    }

    const actorToken = tokens[ex.actorKey] || adminToken;
    const res = await call('POST', '/stock/movements', {
      token: actorToken,
      body: {
        productId: product.id,
        warehouseId: ex.warehouseId,
        type: 'EXIT',
        quantity: ex.quantity,
        reference: ex.reference,
      },
    });
    const mov = must(res, 201, `registrar salida ${ex.sku} (${ex.reference})`);

    await waitFor(
      () => call('GET', '/audit/kardex', {
        token: adminToken,
        query: { productId: product.id, warehouseId: ex.warehouseId, type: 'EXIT', reference: ex.reference, size: 5 },
      }),
      (r) => r.status === 200 && (r.body?.totalElements ?? 0) >= 1,
      { label: `Kardex de salida ${ex.reference}` },
    );
    logCreated(`−${ex.quantity} ${ex.sku} en ${ex.warehouseId === BOD_A ? 'BOD-A' : 'BOD-B'} → saldo ${mov.balanceAfter} (${ex.reference})`);
  }
}

async function seedReturns(tokens, productsBySku) {
  section(8, 'Devoluciones de clientes y garantías de proveedor (RF11)');
  const adminToken = tokens.admin;
  const existingReturns = await fetchAllPages('/audit/returns', { token: adminToken });
  const existingReasons = new Set(existingReturns.map((r) => r.reason.trim().toLowerCase()));

  for (const ret of RETURNS) {
    if (existingReasons.has(ret.reason.trim().toLowerCase())) {
      logSkipped(`Devolución (${ret.origin}): ${ret.reason.slice(0, 58)}…`);
      continue;
    }

    const actorToken = tokens[ret.actorKey] || adminToken;
    const itemsPayload = ret.items.map((it) => {
      const product = productsBySku.get(it.sku.toUpperCase());
      if (!product) throw new Error(`Producto ${it.sku} no encontrado para devolución`);
      return {
        productId: product.id,
        quantity: it.quantity,
        disposition: it.disposition,
        warehouseId: it.warehouseId,
      };
    });

    const res = await call('POST', '/audit/returns', {
      token: actorToken,
      body: {
        origin: ret.origin,
        reason: ret.reason,
        items: itemsPayload,
      },
    });
    const created = must(res, 201, `registrar devolución "${ret.reason.slice(0, 40)}"`);

    const restockCount = ret.items.filter((i) => i.disposition === 'RESTOCK').length;
    if (restockCount > 0) {
      await waitFor(
        () => call('GET', '/audit/kardex', { token: adminToken, query: { reference: `DEV ${created.returnNumber}`, size: 10 } }),
        (r) => r.status === 200 && (r.body?.totalElements ?? 0) >= restockCount,
        { label: `reingreso en Kardex de ${created.returnNumber}` },
      );
    }
    logCreated(`${created.returnNumber} [${ret.origin}] · ${ret.reason.slice(0, 62)}…`);
  }
}

async function applyLogicalRetirements(adminToken, usersByKey, suppliersByKey, productsBySku) {
  section(9, 'Bajas lógicas de referencias obsoletas y personal temporal');

  for (const p of PRODUCTS.filter((x) => !x.active)) {
    const record = productsBySku.get(p.sku.toUpperCase());
    const detail = must(await call('GET', `/products/${record.id}`, { token: adminToken }), 200, `verificar estado de ${p.sku}`);
    if (detail.active) {
      must(await call('DELETE', `/products/${record.id}`, { token: adminToken }), [200, 204], `dar de baja producto ${p.sku}`);
      logAction(`Producto dado de baja: ${p.sku} · ${p.name}`);
    } else {
      logSkipped(`Producto ya dado de baja: ${p.sku}`);
    }
  }

  for (const s of SUPPLIERS.filter((x) => !x.active)) {
    const record = suppliersByKey[s.key];
    const detail = must(await call('GET', `/suppliers/${record.id}`, { token: adminToken }), 200, `verificar estado de ${s.businessName}`);
    if (detail.active) {
      must(await call('DELETE', `/suppliers/${record.id}`, { token: adminToken }), [200, 204], `dar de baja proveedor ${s.businessName}`);
      logAction(`Proveedor dado de baja: ${s.businessName}`);
    } else {
      logSkipped(`Proveedor ya dado de baja: ${s.businessName}`);
    }
  }

  for (const u of USERS.filter((x) => !x.active)) {
    const record = usersByKey[u.key];
    if (record && record.active) {
      must(await call('DELETE', `/users/${record.id}`, { token: adminToken }), [200, 204], `desactivar usuario ${u.email}`);
      logAction(`Usuario desactivado: ${u.fullName} <${u.email}>`);
    } else {
      logSkipped(`Usuario ya inactivo: ${u.fullName}`);
    }
  }
}

async function verifyAndPrintSummary(tokens) {
  section(10, 'Verificación de cadena SHA-256 y métricas del sistema (RNF12, RF12)');
  const auditorToken = tokens.auditorInterno || tokens.admin;

  const verify = must(
    await call('GET', '/audit/kardex/verify', { token: auditorToken }),
    200,
    'verificar integridad de la cadena del Kardex',
  );
  if (!verify.valid) {
    throw new Error(`La cadena de hashes del Kardex reportó inconsistencia en el registro #${verify.firstInvalidEntryId}`);
  }

  const metrics = must(
    await call('GET', '/audit/dashboard/metrics', { token: auditorToken }),
    200,
    'consultar métricas del dashboard',
  );
  const alerts = must(
    await call('GET', '/stock/alerts', { token: tokens.admin }),
    200,
    'consultar alertas de stock',
  );

  const lowCount = alerts.filter((a) => a.status === 'LOW').length;
  const outCount = alerts.filter((a) => a.status === 'OUT_OF_STOCK').length;

  console.log(`  ✓ Cadena Kardex íntegra: ${verify.checkedEntries} movimientos verificados (SHA-256 OK)`);
  console.log(`  ✓ Valor total inventario: ${formatCOP(metrics.inventoryValue)} en ${metrics.totalUnits} unidades`);
  console.log(`  ✓ Productos rastreados:   ${metrics.productsTracked} (${metrics.outOfStockProducts} agotado globalmente)`);
  console.log(`  ✓ Alertas de reposición:  ${alerts.length} activas (${lowCount} en stock bajo, ${outCount} agotados en bodega)`);
  console.log(`  ✓ Movimientos de hoy:     ${metrics.movementsToday}`);

  console.log(`\n${'═'.repeat(70)}`);
  console.log('  LOGITECH SOLUTIONS S.A.S. — DATOS LISTOS PARA LA PÁGINA WEB');
  console.log('═'.repeat(70));
  console.log('  Credenciales disponibles para probar cada rol en la interfaz:\n');
  console.log(`  • ADMIN (Principal)   : ${ADMIN_CREDS.email}  /  (ADMIN_PASSWORD de docker/.env)`);
  console.log(`  • ADMIN (Operaciones) : andres.galvez@logitech.com.co     /  ${SEED_PASSWORD}`);
  console.log(`  • OPERARIO Manizales  : camila.rios@logitech.com.co       /  ${SEED_PASSWORD}`);
  console.log(`  • OPERARIO Medellín   : santiago.mejia@logitech.com.co    /  ${SEED_PASSWORD}`);
  console.log(`  • OPERARIO Garantías  : valentina.ospina@logitech.com.co  /  ${SEED_PASSWORD}`);
  console.log(`  • AUDITOR Interno     : laura.montoya@logitech.com.co     /  ${SEED_PASSWORD}`);
  console.log(`\n  Caso sugerido para buscar en Kardex → Referencia: GARANTIA-DELL-0012`);
  console.log('═'.repeat(70));
}

function runDryValidation() {
  console.log('Ejecutando validación en seco (--dry-run) de datos y saldos por bodega…');
  const skuSet = new Set();
  const barcodeSet = new Set();
  for (const p of PRODUCTS) {
    if (skuSet.has(p.sku)) throw new Error(`SKU duplicado: ${p.sku}`);
    if (barcodeSet.has(p.barcode)) throw new Error(`Código de barras duplicado: ${p.barcode}`);
    skuSet.add(p.sku);
    barcodeSet.add(p.barcode);
  }

  const stock = new Map(); // `${sku}:${wh}` -> { qty, min }
  const ensure = (sku, wh) => {
    const k = `${sku}:${wh}`;
    if (!stock.has(k)) stock.set(k, { sku, wh, qty: 0, min: 0 });
    return stock.get(k);
  };

  for (const o of PURCHASE_ORDERS) {
    if (!SUPPLIERS.some((s) => s.key === o.supplierKey)) throw new Error(`Proveedor inválido en ${o.key}`);
    for (const it of o.items) {
      if (!skuSet.has(it.sku)) throw new Error(`SKU inexistente ${it.sku} en ${o.key}`);
      if (o.targetStatus === 'RECEIVED') ensure(it.sku, o.destinationWarehouseId).qty += it.quantity;
    }
  }
  for (const e of INITIAL_ENTRIES) ensure(e.sku, e.warehouseId).qty += e.quantity;
  for (const t of THRESHOLDS) ensure(t.sku, t.warehouseId).min = t.minThreshold;
  for (const tr of TRANSFERS) {
    const from = ensure(tr.sku, tr.fromWarehouseId);
    if (from.qty < tr.quantity) throw new Error(`Stock insuficiente en transferencia ${tr.reference} (${tr.sku})`);
    from.qty -= tr.quantity;
    ensure(tr.sku, tr.toWarehouseId).qty += tr.quantity;
  }
  for (const ex of EXITS) {
    const cell = ensure(ex.sku, ex.warehouseId);
    if (cell.qty < ex.quantity) throw new Error(`Stock insuficiente en salida ${ex.reference} (${ex.sku}: hay ${cell.qty}, pide ${ex.quantity})`);
    cell.qty -= ex.quantity;
  }
  for (const r of RETURNS) {
    for (const it of r.items) {
      if (!skuSet.has(it.sku)) throw new Error(`SKU inexistente ${it.sku} en devolución`);
      if (it.disposition === 'RESTOCK') ensure(it.sku, it.warehouseId).qty += it.quantity;
    }
  }

  let totalUnits = 0;
  let totalValue = 0;
  const alerts = [];
  for (const cell of stock.values()) {
    const prod = PRODUCTS.find((p) => p.sku === cell.sku);
    totalUnits += cell.qty;
    totalValue += cell.qty * prod.basePrice;
    if (cell.qty === 0) alerts.push(`${cell.sku} [BOD-${cell.wh === BOD_A ? 'A' : 'B'}] OUT_OF_STOCK`);
    else if (cell.qty < cell.min) alerts.push(`${cell.sku} [BOD-${cell.wh === BOD_A ? 'A' : 'B'}] LOW (${cell.qty} < ${cell.min})`);
  }

  console.log(`  ✓ Usuarios: ${USERS.length} | Categorías: ${CATEGORIES.length} | Proveedores: ${SUPPLIERS.length} | Productos: ${PRODUCTS.length}`);
  console.log(`  ✓ Órdenes: ${PURCHASE_ORDERS.length} | Transferencias: ${TRANSFERS.length} | Salidas: ${EXITS.length} | Devoluciones: ${RETURNS.length}`);
  console.log(`  ✓ Unidades proyectadas: ${totalUnits} und | Valor proyectado: ${formatCOP(totalValue)}`);
  console.log(`  ✓ Alertas proyectadas (${alerts.length}):\n    - ${alerts.join('\n    - ')}`);
}

async function main() {
  if (process.argv.includes('--dry-run')) {
    runDryValidation();
    return;
  }

  console.log('Iniciando seeder de LogiTech Solutions S.A.S.');
  console.log(`API Gateway destino: ${API}`);

  await checkGatewayReachable();
  const { tokens, usersByKey } = await seedUsers();
  // Proveedores antes que el catálogo: cada producto se crea con su proveedor principal.
  const suppliersByKey = await seedSuppliers(tokens.admin);
  const { productsBySku } = await seedCatalog(tokens.admin, suppliersByKey);
  await seedPurchaseOrders(tokens, suppliersByKey, productsBySku);
  await seedInitialEntriesAndThresholds(tokens, productsBySku);
  await seedTransfers(tokens, productsBySku);
  await seedExits(tokens, productsBySku);
  await seedReturns(tokens, productsBySku);
  await applyLogicalRetirements(tokens.admin, usersByKey, suppliersByKey, productsBySku);
  await verifyAndPrintSummary(tokens);
}

main().catch((err) => {
  console.error(`\n❌ El seeder se detuvo: ${err.message}`);
  process.exitCode = 1;
});
