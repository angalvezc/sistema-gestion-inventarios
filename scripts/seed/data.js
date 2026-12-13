// Datos maestros y operacionales coherentes para LogiTech Solutions S.A.S.
// Distribuidora de tecnología con dos bodegas:
//   - BOD-A (id: 1) · Manizales (Eje Cafetero)
//   - BOD-B (id: 2) · Medellín  (Antioquia / Hub principal de importación)
//
// Todos los NIT calculan su dígito de verificación con el algoritmo oficial de la DIAN,
// los códigos de barras siguen formato EAN-13 (prefijo GS1 Colombia 770) y los precios
// están expresados en pesos colombianos (COP).

const BOD_A = 1; // Manizales
const BOD_B = 2; // Medellín

const DIAN_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

function nitWithCheckDigit(number) {
  const digits = String(number).split('').reverse();
  const sum = digits.reduce((acc, d, i) => acc + Number(d) * DIAN_WEIGHTS[i], 0);
  const remainder = sum % 11;
  const dv = remainder > 1 ? 11 - remainder : remainder;
  return `${number}-${dv}`;
}

// ---------------- 1. Usuarios y roles (RF01) ----------------
// El administrador inicial (docker/.env: ADMIN_EMAIL) se actualiza con nombre real;
// además se crean cuentas por rol y sede para reflejar trazabilidad real en el Kardex.
const INITIAL_ADMIN_FULL_NAME = 'Mariana Duque Giraldo';

const USERS = [
  {
    key: 'adminOps',
    email: 'andres.galvez@logitech.com.co',
    fullName: 'Andrés Felipe Gálvez Carmona',
    role: 'ADMIN',
    active: true,
    loginOnSeed: true,
    note: 'Gerencia de Operaciones y Compras',
  },
  {
    key: 'opManizales',
    email: 'camila.rios@logitech.com.co',
    fullName: 'Camila Ríos Henao',
    role: 'WAREHOUSE_OPERATOR',
    active: true,
    loginOnSeed: true,
    note: 'Coordinadora Bodega BOD-A · Manizales',
  },
  {
    key: 'opMedellin',
    email: 'santiago.mejia@logitech.com.co',
    fullName: 'Santiago Mejía Restrepo',
    role: 'WAREHOUSE_OPERATOR',
    active: true,
    loginOnSeed: true,
    note: 'Coordinador Bodega BOD-B · Medellín',
  },
  {
    key: 'opAuxiliar',
    email: 'valentina.ospina@logitech.com.co',
    fullName: 'Valentina Ospina Toro',
    role: 'WAREHOUSE_OPERATOR',
    active: true,
    loginOnSeed: true,
    note: 'Auxiliar de Despachos y Garantías · Manizales',
  },
  {
    key: 'auditorInterno',
    email: 'laura.montoya@logitech.com.co',
    fullName: 'Laura Montoya Salazar',
    role: 'AUDITOR',
    active: true,
    loginOnSeed: true,
    note: 'Auditora Interna de Inventarios',
  },
  {
    key: 'auditorExterno',
    email: 'carlos.restrepo@logitech.com.co',
    fullName: 'Carlos Eduardo Restrepo Vélez',
    role: 'AUDITOR',
    active: true,
    loginOnSeed: false, // muestra "Nunca" en último ingreso
    note: 'Revisor Fiscal Externo',
  },
  {
    key: 'opInactivo',
    email: 'julian.cardona@logitech.com.co',
    fullName: 'Julián Cardona Aristizábal',
    role: 'WAREHOUSE_OPERATOR',
    active: false, // baja lógica para demostrar estado Inactivo en la tabla
    loginOnSeed: false,
    note: 'Operario temporal (contrato finalizado)',
  },
];

// ---------------- 2. Categorías (RF02) ----------------
// Las 5 primeras ya vienen en 001_init.sql; las 2 últimas amplían el portafolio B2B.
// Árbol de un solo nivel (RF02, Entrega 4): categoría principal > subcategorías.
// Cada producto va en una subcategoría, nunca en la categoría principal.
const CATEGORIES = [
  {
    name: 'Computadores',
    description: 'Equipos de cómputo corporativos: portátiles, escritorio y servidores',
    children: [
      { name: 'Portátiles', description: 'Laptops corporativas y de diseño' },
      { name: 'Equipos de escritorio', description: 'Torres, mini PC y equipos todo en uno' },
      { name: 'Servidores', description: 'Servidores torre y rack para pymes y centros de datos' },
    ],
  },
  {
    name: 'Monitores y Video',
    description: 'Pantallas para oficina, diseño y productividad',
    children: [
      { name: 'Monitores', description: 'Monitores 4K, UltraWide y de calibración profesional' },
    ],
  },
  {
    name: 'Periféricos',
    description: 'Dispositivos de entrada, audio y captura de datos',
    children: [
      { name: 'Teclados y mouse', description: 'Teclados mecánicos, mouse ergonómicos y combos' },
      { name: 'Audio y diademas', description: 'Diademas UC, audífonos y altavoces para llamadas' },
      { name: 'Lectores de código de barras', description: 'Lectores 1D/2D para bodega y punto de venta' },
    ],
  },
  {
    name: 'Redes',
    description: 'Infraestructura de red cableada e inalámbrica',
    children: [
      { name: 'Routers', description: 'Routers empresariales y balanceadores' },
      { name: 'Switches', description: 'Switches administrables y no administrables' },
      { name: 'Access Points', description: 'Puntos de acceso Wi-Fi 6 y 6E' },
      { name: 'Cableado estructurado', description: 'Bobinas UTP, patch cords y accesorios de cableado' },
    ],
  },
  {
    name: 'Componentes',
    description: 'Partes internas para armar o actualizar equipos',
    children: [
      { name: 'Procesadores', description: 'CPU de escritorio y estación de trabajo' },
      { name: 'Memorias RAM', description: 'Módulos DDR4 y DDR5' },
      { name: 'Tarjetas de video', description: 'GPU para diseño, render y cómputo' },
      { name: 'Fuentes de poder', description: 'Fuentes ATX certificadas 80 Plus' },
    ],
  },
  {
    name: 'Almacenamiento',
    description: 'Almacenamiento interno y externo',
    children: [
      { name: 'Unidades SSD', description: 'SSD SATA y M.2 NVMe' },
      { name: 'Discos duros', description: 'Discos HDD para NAS y servidores' },
    ],
  },
  {
    name: 'Energía y Protección',
    description: 'Respaldo y protección eléctrica de los equipos',
    children: [
      { name: 'UPS', description: 'UPS interactivas y en línea' },
      { name: 'Reguladores de voltaje', description: 'Reguladores automáticos de voltaje' },
    ],
  },
];

// ---------------- 3. Proveedores (RF08) ----------------
const SUPPLIERS = [
  {
    key: 'ingram',
    nit: nitWithCheckDigit('830025441'),
    businessName: 'Ingram Micro Colombia S.A.S.',
    email: 'ventas.corporativas@ingrammicro.com.co',
    phone: '+57 601 742 8800',
    address: 'Parque Industrial Zona Franca Fontibón Bodega 14, Bogotá D.C.',
    paymentTerms: 'Crédito 45 días',
    leadTimeDays: 3,
    active: true,
    contacts: [
      { name: 'Marcela Patiño Gómez', role: 'Gerente de Cuenta Eje Cafetero', email: 'marcela.patino@ingrammicro.com.co', phone: '+57 310 452 1908' },
      { name: 'Hernán Darío Soto', role: 'Coordinador Logístico Nacional', email: 'logistica.co@ingrammicro.com.co', phone: '+57 601 742 8815' },
    ],
  },
  {
    key: 'nexsys',
    nit: nitWithCheckDigit('800042719'),
    businessName: 'Nexsys de Colombia S.A.S.',
    email: 'pedidos.hardware@nexsysla.com',
    phone: '+57 601 745 9000',
    address: 'Autopista Medellín Km 2.5 Parque Empresarial Oikos, Cota',
    paymentTerms: 'Crédito 30 días',
    leadTimeDays: 2,
    active: true,
    contacts: [
      { name: 'Juan Sebastián Londoño', role: 'Especialista Dell & HPE', email: 'juan.londono@nexsysla.com', phone: '+57 315 884 2210' },
      { name: 'Paola Andrea Quintero', role: 'Analista de Cartera y Facturación', email: 'cartera.colombia@nexsysla.com', phone: '+57 601 745 9032' },
    ],
  },
  {
    key: 'mps',
    nit: nitWithCheckDigit('800231554'),
    businessName: 'MPS Mayorista de Colombia S.A.',
    email: 'comercial.antioquia@mps.com.co',
    phone: '+57 604 444 9120',
    address: 'Carrera 48 # 14-68 Zona Industrial Guayabal, Medellín',
    paymentTerms: 'Crédito 30 días',
    leadTimeDays: 1,
    active: true,
    contacts: [
      { name: 'Esteban Arango Correa', role: 'Ejecutivo Comercial Antioquia', email: 'earango@mps.com.co', phone: '+57 300 618 4590' },
      { name: 'Diana Carolina Vélez', role: 'Garantías y RMA', email: 'garantias@mps.com.co', phone: '+57 604 444 9145' },
    ],
  },
  {
    key: 'licencias',
    nit: nitWithCheckDigit('900348112'),
    businessName: 'Tecnología y Periféricos Andinos S.A.S.',
    email: 'distribucion@tecnoandinos.co',
    phone: '+57 601 658 3400',
    address: 'Calle 98 # 22-64 Oficina 704 Chicó Norte, Bogotá D.C.',
    paymentTerms: 'Crédito 30 días',
    leadTimeDays: 2,
    active: true,
    contacts: [
      { name: 'Natalia Bermúdez Mora', role: 'Asesora Comercial Senior', email: 'nbermudez@tecnoandinos.co', phone: '+57 312 509 7731' },
    ],
  },
  {
    key: 'redesAndinas',
    nit: nitWithCheckDigit('900615823'),
    businessName: 'Redes y Cableado Estructurado S.A.S.',
    email: 'proyectos@redesyfibra.com.co',
    phone: '+57 604 322 7640',
    address: 'Calle 10 Sur # 50FF-28 Empresarial Aguacatala, Medellín',
    paymentTerms: 'Crédito 60 días',
    leadTimeDays: 2,
    active: true,
    contacts: [
      { name: 'Mauricio Giraldo Ceballos', role: 'Ingeniero Preventa MikroTik & Cisco', email: 'mgiraldo@redesyfibra.com.co', phone: '+57 317 440 9982' },
      { name: 'Luisa Fernanda Tamayo', role: 'Despachos Medellín y Eje Cafetero', email: 'despachos@redesyfibra.com.co', phone: '+57 604 322 7649' },
    ],
  },
  {
    key: 'energiaCafe',
    nit: nitWithCheckDigit('901184207'),
    businessName: 'Soluciones Energéticas del Café S.A.S.',
    email: 'ventas@energiadelcafe.com.co',
    phone: '+57 606 887 4310',
    address: 'Kilómetro 9 Vía al Magdalena Zona Industrial Maltería, Manizales',
    paymentTerms: 'Contado comercial',
    leadTimeDays: 0, // Entrega inmediata local en Manizales
    active: true,
    contacts: [
      { name: 'Jorge Iván Aristizábal', role: 'Director Comercial Caldas', email: 'jaristizabal@energiadelcafe.com.co', phone: '+57 311 720 6415' },
    ],
  },
  {
    key: 'valleInactivo',
    nit: nitWithCheckDigit('890319405'),
    businessName: 'Importaciones Digitales del Valle Ltda.',
    email: 'contacto@impodigitalvalle.co',
    phone: '+57 602 664 1180',
    address: 'Calle 15 # 32-80 Acopi Yumbo, Valle del Cauca',
    paymentTerms: 'Anticipado 100%',
    leadTimeDays: 7,
    active: false, // Se da de baja tras su orden histórica anulada
    contacts: [
      { name: 'Rodrigo Caicedo Paz', role: 'Representante de Ventas', email: 'rcaicedo@impodigitalvalle.co', phone: '+57 316 294 0011' },
    ],
  },
];

// ---------------- 4. Catálogo de productos (RF02) ----------------
// supplier: proveedor principal de cada producto (Entrega 4), tomado de las órdenes de compra
// de ejemplo; los que no tienen órdenes se asignan al mayorista de su línea.
const PRODUCTS = [
  // Computadores
  {
    sku: 'LAP-LEN-T14G5',
    barcode: '7709100200014',
    name: 'Portátil Lenovo ThinkPad T14 Gen 5 Core Ultra 7',
    description: 'Equipo corporativo ultraliviano de 14 pulgadas WUXGA IPS con procesador Intel Core Ultra 7 155U, chasis certificado MIL-STD-810H y Windows 11 Pro.',
    category: 'Portátiles',
    supplier: 'ingram', // proveedor principal (key de SUPPLIERS)
    basePrice: 5490000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Procesador', value: 'Intel Core Ultra 7 155U (12 núcleos)' },
      { key: 'Memoria RAM', value: '16 GB DDR5-5600 SO-DIMM' },
      { key: 'Almacenamiento', value: '512 GB SSD M.2 PCIe 4.0 NVMe' },
      { key: 'Garantía', value: '3 años Premier Support en sitio' },
    ],
  },
  {
    sku: 'LAP-APP-MBP14M3',
    barcode: '7709100200021',
    name: 'Apple MacBook Pro 14" Chip M3 Pro 18GB / 512GB',
    description: 'Estación móvil para desarrollo de software e ingeniería multimedia con pantalla Liquid Retina XDR y autonomía de hasta 18 horas.',
    category: 'Portátiles',
    supplier: 'ingram', // proveedor principal (key de SUPPLIERS)
    basePrice: 9890000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Chip', value: 'Apple M3 Pro (CPU 11 núcleos / GPU 14 núcleos)' },
      { key: 'Memoria unificada', value: '18 GB' },
      { key: 'Almacenamiento', value: '512 GB SSD' },
      { key: 'Color', value: 'Negro Espacial (Space Black)' },
    ],
  },
  {
    sku: 'PC-DEL-OPT7020',
    barcode: '7709100200038',
    name: 'Computador Dell OptiPlex 7020 Micro Core i7-14700T',
    description: 'Mini PC empresarial de bajo consumo ideal para puestos administrativos, consultorios clínicos y puntos de atención.',
    category: 'Equipos de escritorio',
    supplier: 'nexsys', // proveedor principal (key de SUPPLIERS)
    basePrice: 3650000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Procesador', value: 'Intel Core i7-14700T vPro' },
      { key: 'Memoria RAM', value: '16 GB DDR5' },
      { key: 'Almacenamiento', value: '512 GB SSD NVMe' },
      { key: 'Factor de forma', value: 'Micro (1.2 litros) con montaje VESA' },
    ],
  },
  {
    sku: 'SRV-HPE-ML30G11',
    barcode: '7709100200045',
    name: 'Servidor HPE ProLiant ML30 Gen11 Xeon E-2434',
    description: 'Servidor en torre para sucursales y pymes con gestión remota HPE iLO 6, memoria ECC y bahías hot-plug redundantes.',
    category: 'Servidores',
    supplier: 'nexsys', // proveedor principal (key de SUPPLIERS)
    basePrice: 11900000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Procesador', value: 'Intel Xeon E-2434 3.4 GHz (4 núcleos)' },
      { key: 'Memoria RAM', value: '32 GB DDR5 ECC UDIMM' },
      { key: 'Fuente', value: '500W Flex Slot Platinum Hot-Plug' },
      { key: 'Administración', value: 'HPE Integrated Lights-Out 6 (iLO 6)' },
    ],
  },
  {
    sku: 'LAP-LEN-IDP3-OBS',
    barcode: '7709100200250',
    name: 'Portátil Lenovo IdeaPad 3 15ITL6 Core i3 Gen 11',
    description: 'Referencia de generación anterior retirada del portafolio comercial activo; sustituida por línea corporativa Gen 5.',
    category: 'Portátiles',
    supplier: 'valleInactivo', // proveedor principal (key de SUPPLIERS)
    basePrice: 1890000,
    unit: 'UND',
    active: false, // Dado de baja
    specs: [
      { key: 'Procesador', value: 'Intel Core i3-1115G4' },
      { key: 'Memoria RAM', value: '8 GB DDR4' },
      { key: 'Estado catálogo', value: 'Descontinuado por fabricante' },
    ],
  },

  // Monitores y Video
  {
    sku: 'MON-DEL-U2723QE',
    barcode: '7709100200052',
    name: 'Monitor Dell UltraSharp 27" 4K USB-C Hub (U2723QE)',
    description: 'Monitor profesional 4K UHD con tecnología IPS Black, concentrador RJ45 + USB-C de 90W Power Delivery y KVM integrado.',
    category: 'Monitores',
    supplier: 'nexsys', // proveedor principal (key de SUPPLIERS)
    basePrice: 2790000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Resolución', value: '3840 x 2160 (4K UHD) a 60 Hz' },
      { key: 'Panel', value: 'IPS Black · 98% DCI-P3' },
      { key: 'Conectividad', value: 'USB-C 90W, RJ45 Ethernet, DisplayPort, HDMI' },
    ],
  },
  {
    sku: 'MON-LGE-34WN80C',
    barcode: '7709100200069',
    name: 'Monitor Curvo LG UltraWide 34" WQHD IPS USB-C',
    description: 'Pantalla panorámica 21:9 curva diseñada para analistas financieros, centros de monitoreo NOC y estaciones multitarea.',
    category: 'Monitores',
    supplier: 'ingram', // proveedor principal (key de SUPPLIERS)
    basePrice: 2450000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Resolución', value: '3440 x 1440 (UltraWide QHD)' },
      { key: 'Cobertura color', value: 'sRGB 99% · HDR10' },
      { key: 'Puerto principal', value: 'USB Tipo-C (60W PD)' },
    ],
  },
  {
    sku: 'MON-ASU-PA248QV',
    barcode: '7709100200076',
    name: 'Monitor ASUS ProArt Display PA248QV 24.1" Calman Verified',
    description: 'Monitor calibrado de fábrica (Delta E < 2) con proporción 16:10 WUXGA para estudios de diseño, arquitectura y fotografía.',
    category: 'Monitores',
    supplier: 'mps', // proveedor principal (key de SUPPLIERS)
    basePrice: 1380000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Resolución', value: '1920 x 1200 (16:10 WUXGA) · 75 Hz' },
      { key: 'Precisión color', value: 'Calman Verified · Delta E < 2' },
      { key: 'Ergonomía', value: 'Pivote 90°, altura, giro e inclinación' },
    ],
  },

  // Periféricos
  {
    sku: 'PER-LOG-MXM3S',
    barcode: '7709100200083',
    name: 'Mouse Inalámbrico Logitech MX Master 3S Grafito',
    description: 'Mouse ergonómico de precisión 8000 DPI con clicks silenciosos Quiet Click, rueda electromagnética MagSpeed y receptor Logi Bolt.',
    category: 'Teclados y mouse',
    supplier: 'mps', // proveedor principal (key de SUPPLIERS)
    basePrice: 489000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Sensor', value: 'Darkfield alta precisión 8000 DPI' },
      { key: 'Conectividad', value: 'Bluetooth Low Energy + Receptor Logi Bolt' },
      { key: 'Carga', value: 'USB-C rápida (hasta 70 días por carga)' },
    ],
  },
  {
    sku: 'PER-KEY-K8PRO',
    barcode: '7709100200090',
    name: 'Teclado Mecánico Keychron K8 Pro QMK/VIA Español ISO',
    description: 'Teclado TKL inalámbrico y cableado con distribución en español, switches Gateron G Pro Brown táctiles y espuma acústica.',
    category: 'Teclados y mouse',
    supplier: 'mps', // proveedor principal (key de SUPPLIERS)
    basePrice: 560000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Formato', value: 'TKL (80%) Distribución Español ISO' },
      { key: 'Switches', value: 'Gateron G Pro Brown Hot-Swappable' },
      { key: 'Compatibilidad', value: 'Windows, macOS y Linux (QMK/VIA)' },
    ],
  },
  {
    sku: 'PER-JAB-EV265',
    barcode: '7709100200106',
    name: 'Diadema Inalámbrica Jabra Evolve2 65 UC Stereo USB-A',
    description: 'Auriculares profesionales para contact center y trabajo híbrido con cancelación pasiva de ruido, busylight 360° y 37 h de batería.',
    category: 'Audio y diademas',
    supplier: 'licencias', // proveedor principal (key de SUPPLIERS)
    basePrice: 920000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Micrófonos', value: 'Arreglo de 3 micrófonos digitales MEMS' },
      { key: 'Autonomía', value: 'Hasta 37 horas de conversación' },
      { key: 'Alcance', value: 'Bluetooth 5.0 hasta 30 m con adaptador Link 380' },
    ],
  },
  {
    sku: 'PER-HON-1472G',
    barcode: '7709100200113',
    name: 'Lector Inalámbrico 2D Honeywell Voyager XP 1472g',
    description: 'Escáner industrial de códigos de barras 1D/2D y QR para operación en bodega, recepción de mercancía y punto de venta.',
    category: 'Lectores de código de barras',
    supplier: 'licencias', // proveedor principal (key de SUPPLIERS)
    basePrice: 840000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Lectura', value: 'Imager 1D, PDF, 2D y QR incluso dañados' },
      { key: 'Protección', value: 'IP42 · resiste 30 caídas desde 1.8 m' },
      { key: 'Base', value: 'Cuna de carga y comunicación Bluetooth Clase 2' },
    ],
  },

  // Redes
  {
    sku: 'RED-MIK-RB5009',
    barcode: '7709100200120',
    name: 'Router Empresarial MikroTik RB5009UG+S+IN SFP+ 10G',
    description: 'Router multicore ARM64 de alto desempeño con puerto 2.5G Ethernet, jaula SFP+ 10Gbps y RouterOS v7 Nivel 5.',
    category: 'Routers',
    supplier: 'redesAndinas', // proveedor principal (key de SUPPLIERS)
    basePrice: 1190000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'CPU', value: 'Marvell Armada Quad-Core ARMv8 1.4 GHz' },
      { key: 'Puertos', value: '7x GbE + 1x 2.5GbE + 1x SFP+ 10G' },
      { key: 'Sistema', value: 'RouterOS v7 Licencia Nivel 5' },
    ],
  },
  {
    sku: 'RED-UBI-U6PRO',
    barcode: '7709100200137',
    name: 'Access Point Wi-Fi 6 Ubiquiti UniFi U6 Pro Dual-Band',
    description: 'Punto de acceso empresarial PoE de alta densidad capaz de soportar más de 300 clientes concurrentes con tasa agregada de 5.3 Gbps.',
    category: 'Access Points',
    supplier: 'redesAndinas', // proveedor principal (key de SUPPLIERS)
    basePrice: 890000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Estándar Wi-Fi', value: 'Wi-Fi 6 (802.11ax) MU-MIMO 4x4 en 5 GHz' },
      { key: 'Alimentación', value: 'PoE 802.3at (consumo máx. 13W)' },
      { key: 'Montaje', value: 'Techo o pared (kit metálico incluido)' },
    ],
  },
  {
    sku: 'RED-CIS-CBS250',
    barcode: '7709100200144',
    name: 'Switch Administrable Cisco Business CBS250-24T-4G',
    description: 'Switch inteligente Capa 2/3 estático de 24 puertos Gigabit Ethernet más 4 uplinks SFP de fibra óptica.',
    category: 'Switches',
    supplier: 'redesAndinas', // proveedor principal (key de SUPPLIERS)
    basePrice: 2150000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Puertos', value: '24x 10/100/1000 + 4x Gigabit SFP' },
      { key: 'Capacidad conmutación', value: '56 Gbps · 41.66 Mpps' },
      { key: 'Formato', value: 'Rackeable 1U sin ventiladores (fanless)' },
    ],
  },
  {
    sku: 'RED-PAN-UTPC6',
    barcode: '7709100200151',
    name: 'Bobina Cable UTP Categoría 6 Panduit NetKey 305m Azul',
    description: 'Caja dispensadora Reelex con 305 metros de cable UTP Cat 6 100% cobre sólido 24 AWG certificado CM para cableado estructurado.',
    category: 'Cableado estructurado',
    supplier: 'redesAndinas', // proveedor principal (key de SUPPLIERS)
    basePrice: 780000,
    unit: 'CAJA',
    active: true,
    specs: [
      { key: 'Conductor', value: '100% Cobre sólido 24 AWG' },
      { key: 'Presentación', value: 'Caja Reelex por 305 metros (1000 ft)' },
      { key: 'Norma', value: 'ANSI/TIA-568.2-D Categoría 6 · Flame Rating CM' },
    ],
  },
  {
    sku: 'RED-PAN-PC6A24',
    barcode: '7709100200168',
    name: 'Caja x24 Patch Cords UTP Cat 6A Panduit 2.1m Certificados',
    description: 'Caja máster de 24 latiguillos certificados 10GBASE-T para cuartos de telecomunicaciones y racks de distribución.',
    category: 'Cableado estructurado',
    supplier: 'redesAndinas', // proveedor principal (key de SUPPLIERS)
    basePrice: 1120000,
    unit: 'CAJA',
    active: true,
    specs: [
      { key: 'Contenido por caja', value: '24 unidades de 2.1 metros (7 ft)' },
      { key: 'Categoría', value: 'Cat 6A 10 Gb/s blindaje UTP delgado 28 AWG' },
    ],
  },
  {
    sku: 'RED-TPL-SF1016-OBS',
    barcode: '7709100200267',
    name: 'Switch TP-Link TL-SF1016D 16 Puertos Fast Ethernet 10/100',
    description: 'Conmutador no administrable 10/100 Mbps retirado del catálogo por transición completa a estándar Gigabit.',
    category: 'Switches',
    supplier: 'valleInactivo', // proveedor principal (key de SUPPLIERS)
    basePrice: 145000,
    unit: 'UND',
    active: false, // Dado de baja
    specs: [
      { key: 'Velocidad', value: '10/100 Mbps Fast Ethernet' },
      { key: 'Estado catálogo', value: 'Dado de baja por obsolescencia técnica' },
    ],
  },

  // Componentes
  {
    sku: 'COM-KIN-DDR532',
    barcode: '7709100200175',
    name: 'Kit Memoria RAM Kingston FURY Beast 32GB (2x16GB) DDR5-6000',
    description: 'Módulos DDR5 de baja latencia CL36 compatibles con perfiles AMD EXPO e Intel XMP 3.0 para estaciones de alto rendimiento.',
    category: 'Memorias RAM',
    supplier: 'mps', // proveedor principal (key de SUPPLIERS)
    basePrice: 640000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Capacidad', value: '32 GB (Kit 2 x 16 GB)' },
      { key: 'Frecuencia', value: '6000 MT/s · Latencia CL36' },
      { key: 'Perfiles', value: 'Intel XMP 3.0 y AMD EXPO' },
    ],
  },
  {
    sku: 'COM-AMD-R77700X',
    barcode: '7709100200182',
    name: 'Procesador AMD Ryzen 7 7700X 8 Núcleos / 16 Hilos AM5',
    description: 'Procesador arquitectura Zen 4 de 5 nm hasta 5.4 GHz Boost para estaciones de compilación, CAD y análisis de datos.',
    category: 'Procesadores',
    supplier: 'mps', // proveedor principal (key de SUPPLIERS)
    basePrice: 1690000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Socket', value: 'AM5 (LGA 1718)' },
      { key: 'Frecuencia', value: 'Base 4.5 GHz / Boost hasta 5.4 GHz' },
      { key: 'Caché total', value: '40 MB (32 MB L3 + 8 MB L2)' },
    ],
  },
  {
    sku: 'GPU-ASU-RTX4060',
    barcode: '7709100200199',
    name: 'Tarjeta de Video ASUS ProArt GeForce RTX 4060 OC 8GB GDDR6',
    description: 'Aceleradora gráfica compacta de 2.5 ranuras optimizada para flujos de creación BIM, Blender, Adobe y renderizado IA.',
    category: 'Tarjetas de video',
    supplier: 'ingram', // proveedor principal (key de SUPPLIERS)
    basePrice: 1950000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'VRAM', value: '8 GB GDDR6 · Bus 128-bit' },
      { key: 'Núcleos CUDA', value: '3072 · Arquitectura Ada Lovelace' },
      { key: 'Salidas de video', value: '3x DisplayPort 1.4a + 1x HDMI 2.1a' },
    ],
  },
  {
    sku: 'COM-COR-RM750E',
    barcode: '7709100200205',
    name: 'Fuente de Poder Corsair RM750e 750W 80 Plus Gold ATX 3.0',
    description: 'Fuente totalmente modular certificada ATX 3.0 y PCIe 5.0 con condensadores industriales a 105 °C y modo Zero RPM.',
    category: 'Fuentes de poder',
    supplier: 'mps', // proveedor principal (key de SUPPLIERS)
    basePrice: 590000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Potencia', value: '750W Continuos · 80 PLUS Gold' },
      { key: 'Estándar', value: 'ATX 3.0 / Conector nativo 12VHPWR' },
      { key: 'Cableado', value: '100% Modular de bajo perfil' },
    ],
  },

  // Almacenamiento
  {
    sku: 'ALM-SAM-990P1T',
    barcode: '7709100200212',
    name: 'Unidad SSD M.2 NVMe Samsung 990 PRO 1TB PCIe 4.0',
    description: 'Unidad de estado sólido empresarial y entusiasta con lecturas secuenciales hasta 7450 MB/s y cifrado AES 256-bit.',
    category: 'Unidades SSD',
    supplier: 'nexsys', // proveedor principal (key de SUPPLIERS)
    basePrice: 620000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Interfaz', value: 'PCIe Gen 4.0 x4, NVMe 2.0 (M.2 2280)' },
      { key: 'Velocidad', value: '7450 MB/s lectura · 6900 MB/s escritura' },
      { key: 'Durabilidad', value: '600 TBW' },
    ],
  },
  {
    sku: 'ALM-SEA-IW8TB',
    barcode: '7709100200229',
    name: 'Disco Duro Seagate IronWolf 8TB SATA 7200RPM Especial NAS',
    description: 'Disco magnético CMR diseñado para operación continua 24/7 en servidores NAS y arreglos RAID empresariales.',
    category: 'Discos duros',
    supplier: 'licencias', // proveedor principal (key de SUPPLIERS)
    basePrice: 1280000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Capacidad', value: '8 TB · Tecnología CMR (No SMR)' },
      { key: 'Velocidad giro', value: '7200 RPM · Caché 256 MB' },
      { key: 'Sensores RV', value: 'Integrados para chasis de hasta 8 bahías' },
    ],
  },

  // Energía y Protección
  {
    sku: 'ENE-APC-BR1500G',
    barcode: '7709100200236',
    name: 'UPS Interactiva APC Back-UPS Pro 1500VA / 865W AVR LCD',
    description: 'Sistema de alimentación ininterrumpida con regulación automática de voltaje AVR, pantalla LCD de diagnóstico y 10 salidas.',
    category: 'UPS',
    supplier: 'energiaCafe', // proveedor principal (key de SUPPLIERS)
    basePrice: 1490000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Capacidad', value: '1500 VA / 865 W' },
      { key: 'Salidas', value: '5 con respaldo batería + 5 protección sobretensión' },
      { key: 'Regulación', value: 'AVR Boost & Trim automático 120V' },
    ],
  },
  {
    sku: 'ENE-FOR-FVR2202',
    barcode: '7709100200243',
    name: 'Regulador Automático de Voltaje Forza FVR-2202 2200VA',
    description: 'Regulador compacto con protección térmica, supresor de picos para línea eléctrica y 8 tomacorrientes NEMA 5-15R.',
    category: 'Reguladores de voltaje',
    supplier: 'energiaCafe', // proveedor principal (key de SUPPLIERS)
    basePrice: 235000,
    unit: 'UND',
    active: true,
    specs: [
      { key: 'Capacidad', value: '2200 VA / 1100 W' },
      { key: 'Tomas', value: '8 salidas NEMA 5-15R reguladas' },
      { key: 'Protección', value: 'Termofusible integrado + retardo de reconexión' },
    ],
  },
];

// ---------------- 5. Órdenes de compra (RF09, RF10) ----------------
// Cubre los 4 estados del ciclo de vida: RECEIVED (6), APPROVED (2), DRAFT (2) y CANCELLED (1).
// Las RECEIVED disparan purchase.received por RabbitMQ y alimentan el stock y el Kardex.
const PURCHASE_ORDERS = [
  {
    key: 'OC-INGRAM-MED-01',
    supplierKey: 'ingram',
    destinationWarehouseId: BOD_B,
    targetStatus: 'RECEIVED',
    createdByKey: 'admin',
    approvedByKey: 'adminOps',
    receivedByKey: 'opMedellin',
    items: [
      { sku: 'LAP-LEN-T14G5', quantity: 20, unitCost: 4350000 },
      { sku: 'LAP-APP-MBP14M3', quantity: 10, unitCost: 8100000 },
      { sku: 'MON-LGE-34WN80C', quantity: 12, unitCost: 1920000 },
      { sku: 'GPU-ASU-RTX4060', quantity: 4, unitCost: 1520000 },
    ],
  },
  {
    key: 'OC-NEXSYS-MZL-02',
    supplierKey: 'nexsys',
    destinationWarehouseId: BOD_A,
    targetStatus: 'RECEIVED',
    createdByKey: 'adminOps',
    approvedByKey: 'admin',
    receivedByKey: 'opManizales',
    items: [
      { sku: 'PC-DEL-OPT7020', quantity: 18, unitCost: 2890000 },
      { sku: 'SRV-HPE-ML30G11', quantity: 4, unitCost: 9450000 },
      { sku: 'MON-DEL-U2723QE', quantity: 14, unitCost: 2180000 },
    ],
  },
  {
    key: 'OC-MPS-MED-03',
    supplierKey: 'mps',
    destinationWarehouseId: BOD_B,
    targetStatus: 'RECEIVED',
    createdByKey: 'admin',
    approvedByKey: 'admin',
    receivedByKey: 'opMedellin',
    items: [
      { sku: 'PER-LOG-MXM3S', quantity: 35, unitCost: 355000 },
      { sku: 'PER-KEY-K8PRO', quantity: 24, unitCost: 410000 },
      { sku: 'MON-ASU-PA248QV', quantity: 10, unitCost: 1050000 },
      { sku: 'COM-KIN-DDR532', quantity: 16, unitCost: 485000 },
    ],
  },
  {
    key: 'OC-ANDINOS-MZL-04',
    supplierKey: 'licencias',
    destinationWarehouseId: BOD_A,
    targetStatus: 'RECEIVED',
    createdByKey: 'adminOps',
    approvedByKey: 'adminOps',
    receivedByKey: 'opManizales',
    items: [
      { sku: 'PER-JAB-EV265', quantity: 25, unitCost: 690000 },
      { sku: 'PER-HON-1472G', quantity: 12, unitCost: 630000 },
      { sku: 'ALM-SAM-990P1T', quantity: 15, unitCost: 465000 },
      { sku: 'ALM-SEA-IW8TB', quantity: 8, unitCost: 980000 },
    ],
  },
  {
    key: 'OC-REDES-MED-05',
    supplierKey: 'redesAndinas',
    destinationWarehouseId: BOD_B,
    targetStatus: 'RECEIVED',
    createdByKey: 'admin',
    approvedByKey: 'adminOps',
    receivedByKey: 'opMedellin',
    items: [
      { sku: 'RED-MIK-RB5009', quantity: 10, unitCost: 895000 },
      { sku: 'RED-UBI-U6PRO', quantity: 20, unitCost: 680000 },
      { sku: 'RED-CIS-CBS250', quantity: 8, unitCost: 1640000 },
      { sku: 'RED-PAN-UTPC6', quantity: 16, unitCost: 590000 },
    ],
  },
  {
    key: 'OC-ENERGIA-MZL-06',
    supplierKey: 'energiaCafe',
    destinationWarehouseId: BOD_A,
    targetStatus: 'RECEIVED',
    createdByKey: 'admin',
    approvedByKey: 'admin',
    receivedByKey: 'opAuxiliar',
    items: [
      { sku: 'ENE-APC-BR1500G', quantity: 10, unitCost: 1140000 },
      { sku: 'ENE-FOR-FVR2202', quantity: 30, unitCost: 172000 },
    ],
  },
  // Orden histórica ANULADA (con el proveedor que luego quedó dado de baja)
  {
    key: 'OC-VALLE-CANCEL-07',
    supplierKey: 'valleInactivo',
    destinationWarehouseId: BOD_A,
    targetStatus: 'CANCELLED',
    createdByKey: 'adminOps',
    cancelledByKey: 'admin',
    items: [
      { sku: 'LAP-LEN-IDP3-OBS', quantity: 15, unitCost: 1490000 },
      { sku: 'RED-TPL-SF1016-OBS', quantity: 20, unitCost: 108000 },
    ],
  },
  // Órdenes APROBADAS (listas para hacer clic en "Recibir en bodega" durante la demostración)
  {
    key: 'OC-INGRAM-REPOSICION-08',
    supplierKey: 'ingram',
    destinationWarehouseId: BOD_B,
    targetStatus: 'APPROVED',
    createdByKey: 'admin',
    approvedByKey: 'adminOps',
    items: [
      { sku: 'GPU-ASU-RTX4060', quantity: 8, unitCost: 1510000 },
      { sku: 'LAP-APP-MBP14M3', quantity: 4, unitCost: 8050000 },
    ],
  },
  {
    key: 'OC-NEXSYS-REPOSICION-09',
    supplierKey: 'nexsys',
    destinationWarehouseId: BOD_A,
    targetStatus: 'APPROVED',
    createdByKey: 'adminOps',
    approvedByKey: 'admin',
    items: [
      { sku: 'SRV-HPE-ML30G11', quantity: 3, unitCost: 9400000 },
      { sku: 'ALM-SAM-990P1T', quantity: 12, unitCost: 460000 },
    ],
  },
  // Órdenes en BORRADOR (listas para aprobar o anular en vivo como ADMIN)
  {
    key: 'OC-REDES-DRAFT-10',
    supplierKey: 'redesAndinas',
    destinationWarehouseId: BOD_B,
    targetStatus: 'DRAFT',
    createdByKey: 'adminOps',
    items: [
      { sku: 'RED-MIK-RB5009', quantity: 12, unitCost: 885000 },
      { sku: 'RED-PAN-PC6A24', quantity: 8, unitCost: 830000 },
    ],
  },
  {
    key: 'OC-LICENCIAS-DRAFT-11',
    supplierKey: 'licencias',
    destinationWarehouseId: BOD_A,
    targetStatus: 'DRAFT',
    createdByKey: 'admin',
    items: [
      { sku: 'PER-JAB-EV265', quantity: 15, unitCost: 685000 },
      { sku: 'COM-KIN-DDR532', quantity: 10, unitCost: 480000 },
    ],
  },
];

// ---------------- 6. Entradas de corte de inventario inicial (RF04) ----------------
// Saldos físicos auditados al iniciar operación en el sistema para completar ambas sedes.
const INITIAL_ENTRIES = [
  { sku: 'MON-LGE-34WN80C', warehouseId: BOD_A, quantity: 4, reference: 'ACTA-INV-2026-001 · Corte inicial Manizales', actorKey: 'opManizales' },
  { sku: 'MON-ASU-PA248QV', warehouseId: BOD_A, quantity: 5, reference: 'ACTA-INV-2026-001 · Corte inicial Manizales', actorKey: 'opManizales' },
  { sku: 'PER-KEY-K8PRO', warehouseId: BOD_A, quantity: 10, reference: 'ACTA-INV-2026-001 · Corte inicial Manizales', actorKey: 'opManizales' },
  { sku: 'RED-UBI-U6PRO', warehouseId: BOD_A, quantity: 12, reference: 'ACTA-INV-2026-001 · Corte inicial Manizales', actorKey: 'opManizales' },
  { sku: 'RED-CIS-CBS250', warehouseId: BOD_A, quantity: 6, reference: 'ACTA-INV-2026-001 · Corte inicial Manizales', actorKey: 'opManizales' },
  { sku: 'RED-PAN-UTPC6', warehouseId: BOD_A, quantity: 10, reference: 'ACTA-INV-2026-001 · Corte inicial Manizales', actorKey: 'opAuxiliar' },
  { sku: 'RED-PAN-PC6A24', warehouseId: BOD_A, quantity: 6, reference: 'ACTA-INV-2026-001 · Corte inicial Manizales', actorKey: 'opAuxiliar' },
  { sku: 'COM-KIN-DDR532', warehouseId: BOD_A, quantity: 4, reference: 'ACTA-INV-2026-001 · Corte inicial Manizales', actorKey: 'opManizales' },
  { sku: 'COM-AMD-R77700X', warehouseId: BOD_A, quantity: 6, reference: 'ACTA-INV-2026-001 · Corte inicial Manizales', actorKey: 'opManizales' },

  { sku: 'PER-HON-1472G', warehouseId: BOD_B, quantity: 10, reference: 'ACTA-INV-2026-002 · Corte inicial Medellín', actorKey: 'opMedellin' },
  { sku: 'RED-PAN-PC6A24', warehouseId: BOD_B, quantity: 9, reference: 'ACTA-INV-2026-002 · Corte inicial Medellín', actorKey: 'opMedellin' },
  { sku: 'COM-AMD-R77700X', warehouseId: BOD_B, quantity: 10, reference: 'ACTA-INV-2026-002 · Corte inicial Medellín', actorKey: 'opMedellin' },
  { sku: 'COM-COR-RM750E', warehouseId: BOD_B, quantity: 11, reference: 'ACTA-INV-2026-002 · Corte inicial Medellín', actorKey: 'opMedellin' },
  { sku: 'ALM-SAM-990P1T', warehouseId: BOD_B, quantity: 18, reference: 'ACTA-INV-2026-002 · Corte inicial Medellín', actorKey: 'opMedellin' },
  { sku: 'ALM-SEA-IW8TB', warehouseId: BOD_B, quantity: 8, reference: 'ACTA-INV-2026-002 · Corte inicial Medellín', actorKey: 'opMedellin' },
  { sku: 'ENE-FOR-FVR2202', warehouseId: BOD_B, quantity: 25, reference: 'ACTA-INV-2026-002 · Corte inicial Medellín', actorKey: 'opMedellin' },
];

// ---------------- 7. Umbrales mínimos de reposición (RF06) ----------------
// Solo se configuran en las bodegas donde se lleva seguimiento de la referencia.
const THRESHOLDS = [
  { sku: 'LAP-LEN-T14G5', warehouseId: BOD_A, minThreshold: 4 },
  { sku: 'LAP-LEN-T14G5', warehouseId: BOD_B, minThreshold: 6 },
  { sku: 'LAP-APP-MBP14M3', warehouseId: BOD_A, minThreshold: 2 },
  { sku: 'LAP-APP-MBP14M3', warehouseId: BOD_B, minThreshold: 4 },
  { sku: 'PC-DEL-OPT7020', warehouseId: BOD_A, minThreshold: 5 },
  { sku: 'PC-DEL-OPT7020', warehouseId: BOD_B, minThreshold: 5 },
  { sku: 'SRV-HPE-ML30G11', warehouseId: BOD_A, minThreshold: 3 }, // quedará en 2 -> LOW
  { sku: 'MON-DEL-U2723QE', warehouseId: BOD_A, minThreshold: 5 },
  { sku: 'MON-DEL-U2723QE', warehouseId: BOD_B, minThreshold: 4 },
  { sku: 'MON-LGE-34WN80C', warehouseId: BOD_A, minThreshold: 3 },
  { sku: 'MON-LGE-34WN80C', warehouseId: BOD_B, minThreshold: 5 },
  { sku: 'MON-ASU-PA248QV', warehouseId: BOD_A, minThreshold: 3 },
  { sku: 'MON-ASU-PA248QV', warehouseId: BOD_B, minThreshold: 4 },
  { sku: 'PER-LOG-MXM3S', warehouseId: BOD_A, minThreshold: 8 },
  { sku: 'PER-LOG-MXM3S', warehouseId: BOD_B, minThreshold: 10 },
  { sku: 'PER-KEY-K8PRO', warehouseId: BOD_A, minThreshold: 5 },
  { sku: 'PER-KEY-K8PRO', warehouseId: BOD_B, minThreshold: 8 },
  { sku: 'PER-JAB-EV265', warehouseId: BOD_A, minThreshold: 8 },   // quedará en 3 -> LOW
  { sku: 'PER-HON-1472G', warehouseId: BOD_A, minThreshold: 4 },
  { sku: 'PER-HON-1472G', warehouseId: BOD_B, minThreshold: 4 },
  { sku: 'RED-MIK-RB5009', warehouseId: BOD_B, minThreshold: 5 },  // quedará en 2 -> LOW
  { sku: 'RED-UBI-U6PRO', warehouseId: BOD_A, minThreshold: 6 },
  { sku: 'RED-UBI-U6PRO', warehouseId: BOD_B, minThreshold: 8 },
  { sku: 'RED-CIS-CBS250', warehouseId: BOD_A, minThreshold: 3 },
  { sku: 'RED-CIS-CBS250', warehouseId: BOD_B, minThreshold: 3 },
  { sku: 'RED-PAN-UTPC6', warehouseId: BOD_A, minThreshold: 5 },
  { sku: 'RED-PAN-UTPC6', warehouseId: BOD_B, minThreshold: 8 },
  { sku: 'RED-PAN-PC6A24', warehouseId: BOD_A, minThreshold: 4 },
  { sku: 'RED-PAN-PC6A24', warehouseId: BOD_B, minThreshold: 4 },
  { sku: 'COM-KIN-DDR532', warehouseId: BOD_A, minThreshold: 6 },  // quedará en 0 -> OUT_OF_STOCK en Manizales
  { sku: 'COM-KIN-DDR532', warehouseId: BOD_B, minThreshold: 6 },
  { sku: 'COM-AMD-R77700X', warehouseId: BOD_A, minThreshold: 3 },
  { sku: 'COM-AMD-R77700X', warehouseId: BOD_B, minThreshold: 4 },
  { sku: 'GPU-ASU-RTX4060', warehouseId: BOD_B, minThreshold: 3 }, // quedará en 0 total -> OUT_OF_STOCK global
  { sku: 'COM-COR-RM750E', warehouseId: BOD_B, minThreshold: 4 },
  { sku: 'ALM-SAM-990P1T', warehouseId: BOD_A, minThreshold: 6 },  // quedará en 4 -> LOW
  { sku: 'ALM-SAM-990P1T', warehouseId: BOD_B, minThreshold: 8 },
  { sku: 'ALM-SEA-IW8TB', warehouseId: BOD_A, minThreshold: 4 },
  { sku: 'ALM-SEA-IW8TB', warehouseId: BOD_B, minThreshold: 4 },
  { sku: 'ENE-APC-BR1500G', warehouseId: BOD_A, minThreshold: 4 },
  { sku: 'ENE-FOR-FVR2202', warehouseId: BOD_A, minThreshold: 10 },
  { sku: 'ENE-FOR-FVR2202', warehouseId: BOD_B, minThreshold: 10 },
];

// ---------------- 8. Transferencias entre bodegas (RF05) ----------------
const TRANSFERS = [
  {
    sku: 'LAP-LEN-T14G5',
    fromWarehouseId: BOD_B,
    toWarehouseId: BOD_A,
    quantity: 8,
    reference: 'TRASLADO-EJE-2026-001',
    actorKey: 'opMedellin',
  },
  {
    sku: 'LAP-APP-MBP14M3',
    fromWarehouseId: BOD_B,
    toWarehouseId: BOD_A,
    quantity: 3,
    reference: 'TRASLADO-EJE-2026-002',
    actorKey: 'opMedellin',
  },
  {
    sku: 'PC-DEL-OPT7020',
    fromWarehouseId: BOD_A,
    toWarehouseId: BOD_B,
    quantity: 6,
    reference: 'TRASLADO-ANT-2026-003',
    actorKey: 'opManizales',
  },
  {
    sku: 'MON-DEL-U2723QE',
    fromWarehouseId: BOD_A,
    toWarehouseId: BOD_B,
    quantity: 6,
    reference: 'TRASLADO-ANT-2026-004',
    actorKey: 'opManizales',
  },
  {
    sku: 'PER-LOG-MXM3S',
    fromWarehouseId: BOD_B,
    toWarehouseId: BOD_A,
    quantity: 15,
    reference: 'TRASLADO-EJE-2026-005',
    actorKey: 'opMedellin',
  },
];

// ---------------- 9. Salidas por ventas corporativas y garantías (RF04) ----------------
const EXITS = [
  {
    sku: 'LAP-LEN-T14G5',
    warehouseId: BOD_A,
    quantity: 3,
    reference: 'FV-MZL-2026-0101 · Universidad Nacional Sede Manizales',
    actorKey: 'opManizales',
  },
  {
    sku: 'LAP-APP-MBP14M3',
    warehouseId: BOD_B,
    quantity: 2,
    reference: 'FV-MED-2026-0104 · Grupo Empresarial Argos',
    actorKey: 'opMedellin',
  },
  {
    sku: 'RED-MIK-RB5009',
    warehouseId: BOD_B,
    quantity: 8,
    reference: 'FV-MED-2026-0106 · EPM Telecomunicaciones Nodo Norte',
    actorKey: 'opMedellin',
  },
  {
    sku: 'PC-DEL-OPT7020',
    warehouseId: BOD_A,
    quantity: 5,
    reference: 'FV-MZL-2026-0109 · SES Hospital Universitario de Caldas',
    actorKey: 'opManizales',
  },
  {
    sku: 'SRV-HPE-ML30G11',
    warehouseId: BOD_A,
    quantity: 2,
    reference: 'FV-MZL-2026-0111 · Alcaldía de Manizales Centro de Datos',
    actorKey: 'opManizales',
  },
  {
    sku: 'MON-DEL-U2723QE',
    warehouseId: BOD_A,
    quantity: 1,
    reference: 'GARANTIA-DELL-0012 · Entrega de reemplazo por garantía cliente',
    actorKey: 'opAuxiliar',
  },
  {
    sku: 'PER-JAB-EV265',
    warehouseId: BOD_A,
    quantity: 22,
    reference: 'FV-MZL-2026-0114 · Contact Center Digitex Manizales',
    actorKey: 'opManizales',
  },
  {
    sku: 'PER-LOG-MXM3S',
    warehouseId: BOD_B,
    quantity: 6,
    reference: 'FV-MED-2026-0115 · Corporación Ruta N Medellín',
    actorKey: 'opMedellin',
  },
  {
    sku: 'COM-KIN-DDR532',
    warehouseId: BOD_A,
    quantity: 4,
    reference: 'FV-MZL-2026-0116 · Laboratorio Computación Universidad de Caldas',
    actorKey: 'opManizales',
  },
  {
    sku: 'ALM-SAM-990P1T',
    warehouseId: BOD_A,
    quantity: 12,
    reference: 'FV-MZL-2026-0117 · Renovación Tecnológica CHEC Grupo EPM',
    actorKey: 'opAuxiliar',
  },
  {
    sku: 'GPU-ASU-RTX4060',
    warehouseId: BOD_B,
    quantity: 4,
    reference: 'FV-MED-2026-0118 · Estudio Arquitectura BIM El Poblado',
    actorKey: 'opMedellin',
  },
  {
    sku: 'ENE-APC-BR1500G',
    warehouseId: BOD_A,
    quantity: 4,
    reference: 'FV-MZL-2026-0119 · Clínica San Marcel Unidad UCI',
    actorKey: 'opManizales',
  },
];

// ---------------- 10. Devoluciones y garantías (RF11) ----------------
// Incluye el caso trazable completo GARANTIA-DELL-0012 (cliente -> reemplazo -> proveedor)
// además de devoluciones comerciales con ítems de reingreso (RESTOCK) y baja por avería (DAMAGED).
const RETURNS = [
  {
    origin: 'CLIENT',
    reason: 'Factura FV-MZL-2026-0098: monitor presenta parpadeo en puerto USB-C; ingresa a revisión por caso GARANTIA-DELL-0012',
    actorKey: 'opAuxiliar',
    items: [
      { sku: 'MON-DEL-U2723QE', quantity: 1, disposition: 'DAMAGED', warehouseId: BOD_A },
    ],
  },
  {
    origin: 'SUPPLIER',
    reason: 'Nexsys / Dell Colombia envía monitor nuevo sellado como reposición definitiva de garantía GARANTIA-DELL-0012',
    actorKey: 'opAuxiliar',
    items: [
      { sku: 'MON-DEL-U2723QE', quantity: 1, disposition: 'RESTOCK', warehouseId: BOD_A },
    ],
  },
  {
    origin: 'CLIENT',
    reason: 'Factura FV-MED-2026-0115 (Ruta N): devolución de 2 unidades selladas por ajuste de puestos y 1 unidad con blíster averiado en transporte',
    actorKey: 'opMedellin',
    items: [
      { sku: 'PER-LOG-MXM3S', quantity: 2, disposition: 'RESTOCK', warehouseId: BOD_B },
      { sku: 'PER-LOG-MXM3S', quantity: 1, disposition: 'DAMAGED', warehouseId: BOD_B },
    ],
  },
  {
    origin: 'CLIENT',
    reason: 'Factura FV-MZL-2026-0117 (CHEC): reingreso de 1 unidad SSD M.2 sellada de fábrica por equipo portátil fuera de lote de actualización',
    actorKey: 'opManizales',
    items: [
      { sku: 'ALM-SAM-990P1T', quantity: 1, disposition: 'RESTOCK', warehouseId: BOD_A },
    ],
  },
];

module.exports = {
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
};
