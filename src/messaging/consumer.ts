
import "dotenv/config";
import amqp from "amqplib";
import fs from "fs";
import path from "path";

import { updateStockReadModel } from "../readmodel/readmodel";
import { createStockNotification } from "../notifications/notificationService";

const rabbitMQUrl = process.env.RABBITMQ_URL;

if (!rabbitMQUrl) {
  throw new Error("RABBITMQ_URL is missing from .env");
}

const processedFile = path.join(
  process.cwd(),
  "processed-events.json"
);

function getProcessedEvents(): Set<string> {
  if (!fs.existsSync(processedFile)) {
    return new Set();
  }

  const ids: string[] = JSON.parse(
    fs.readFileSync(processedFile, "utf8")
  );

  return new Set(ids);
}

function saveProcessedEvent(id: string) {
  const events = getProcessedEvents();

  events.add(id);

  fs.writeFileSync(
    processedFile,
    JSON.stringify([...events], null, 2)
  );
}

export async function startEventConsumer() {
  const connection = await amqp.connect(rabbitMQUrl!);

  const channel = await connection.createChannel();

  await channel.assertQueue("blinkut-events", {
    durable: true
  });

  await channel.prefetch(1);

  console.log("Blinkut Event Consumer started");

  channel.consume("blinkut-events", async (message) => {
    if (!message) return;

    try {
      const eventData = JSON.parse(
        message.content.toString()
      );

      const eventId = eventData.id;

      if (!eventId) {
        console.warn("Invalid legacy event: missing ID");
        channel.ack(message);
        return;
      }

      const processed = getProcessedEvents();

      if (processed.has(eventId)) {
        console.log("Duplicate event skipped:", eventId);
        channel.ack(message);
        return;
      }

      console.log("Processing event:", eventData.event);

      await processEvent(eventData);

      saveProcessedEvent(eventId);

      console.log("Event processed:", eventId);

      channel.ack(message);
    } catch (error) {
      console.error("Consumer processing failed:", error);
      channel.nack(message, false, true);
    }
  });
}

async function processEvent(eventData: any) {
  switch (eventData.event) {
    case "STOCK_RESERVED": {
      const data = eventData.data;

      updateStockReadModel(
        data.storeId,
        data.productId,
        data.remainingStock
      );

      createStockNotification(
        data.storeId,
        data.productId,
        data.qty
      );

      console.log(
        "Stock reservation event received:",
        data
      );

      break;
    }

    default:
      console.log("Unknown event type:", eventData.event);
  }
}
