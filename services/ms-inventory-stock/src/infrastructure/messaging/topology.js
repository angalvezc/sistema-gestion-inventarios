// Colas de DESTINO de los eventos que publica ms-inventory-stock.
//
// En RabbitMQ, un mensaje que llega a un exchange sin ninguna cola enlazada se descarta.
// Para no perder eventos del Kardex mientras ms-returns-audit no está arriba (o aún no
// existe), stock declara la cola acordada en el contrato con el otro equipo; los eventos
// esperan ahí hasta que el consumidor los lea.
//
// IMPORTANTE para ms-returns-audit: debe declarar la cola con el MISMO nombre y las
// MISMAS opciones; si son distintas, RabbitMQ rechaza la declaración (error 406).
//
// Entrega 4 (Kubernetes): la cola del Kardex es de "consumidor activo único"
// (x-single-active-consumer). Con varias réplicas de ms-returns-audit solo una consume
// a la vez y el Kardex se llena en orden; si esa réplica cae, RabbitMQ pasa el consumo
// a otra. Una cola creada antes con otras opciones no se puede cambiar: en ese caso se
// sigue usando tal como está (mismo comportamiento de la Entrega 3) y se avisa en el log.
const { EVENTS } = require('../../domain/events');

const KARDEX_QUEUE_ARGS = { 'x-single-active-consumer': true };

const OUTBOUND_QUEUES = [
  { queue: 'audit.stock-movement', routingKey: EVENTS.MOVEMENT_CREATED, args: KARDEX_QUEUE_ARGS },
];

// Declara la cola con sus opciones; si ya existe con otras (406), la usa como está.
async function assertQueueCompatible(connection, queue, args) {
  let channel = await connection.createChannel();
  const ignore406 = () => {}; // el 406 cierra el canal; se maneja abajo
  channel.on('error', ignore406);
  try {
    await channel.assertQueue(queue, { durable: true, arguments: args });
    channel.removeListener('error', ignore406); // en adelante, errores normales
    return channel;
  } catch (err) {
    if (err.code !== 406) throw err;
    console.warn(`[rabbitmq] La cola ${queue} ya existe con otras opciones: se usa tal como está`);
    channel = await connection.createChannel();
    await channel.checkQueue(queue);
    return channel;
  }
}

async function declareOutboundQueues(connection, exchange) {
  const setup = await connection.createChannel();
  try {
    await setup.assertExchange(exchange, 'topic', { durable: true });
  } finally {
    await setup.close();
  }
  for (const { queue, routingKey, args } of OUTBOUND_QUEUES) {
    const channel = await assertQueueCompatible(connection, queue, args);
    try {
      await channel.bindQueue(queue, exchange, routingKey);
    } finally {
      await channel.close();
    }
  }
}

module.exports = { declareOutboundQueues, OUTBOUND_QUEUES, KARDEX_QUEUE_ARGS };
