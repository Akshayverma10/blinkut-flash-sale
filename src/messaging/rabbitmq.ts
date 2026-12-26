
import "dotenv/config";
import amqp from "amqplib";

import {
  saveOutboxEvent,
  getPendingOutboxEvents,
  removeOutboxEvent
} from "./outbox";

let connection: any;
let channel: any;

const rabbitMQUrl = process.env.RABBITMQ_URL;

if (!rabbitMQUrl) {
  throw new Error("RABBITMQ_URL is missing from .env");
}

// Connect to RabbitMQ using Confirm Channel
export async function connectRabbitMQ() {
  try {
    connection = await amqp.connect(rabbitMQUrl!);

    channel = await connection.createConfirmChannel();

    await channel.assertQueue("blinkut-events", {
      durable: true
    });

    console.log("RabbitMQ Confirm Channel connected");
  } catch (error) {
    console.error("RabbitMQ connection failed:", error);
    throw error;
  }
}

// Publish one event and wait for broker confirmation
async function publishToRabbitMQ(eventData: any) {
  if (!channel) {
    throw new Error("RabbitMQ channel is not connected");
  }

  const messageBuffer = Buffer.from(
    JSON.stringify(eventData)
  );

  const published = channel.sendToQueue(
    "blinkut-events",
    messageBuffer,
    {
      persistent: true
    }
  );

  if (!published) {
    await new Promise<void>((resolve) => {
      channel.once("drain", resolve);
    });
  }

  await channel.waitForConfirms();

  console.log("RabbitMQ confirmed event:", eventData.event);
}

// Save event in Outbox first, then publish
export async function publishEvent(
  event: string,
  data: object
) {
  const savedEvent = saveOutboxEvent(event, data);

  try {
    await publishToRabbitMQ(savedEvent);

    removeOutboxEvent(savedEvent.id);

    console.log("Outbox event delivered:", savedEvent.id);
  } catch (error) {
    console.error(
      "Event remains pending in Outbox:",
      savedEvent.id,
      error
    );

    throw error;
  }
}

// Retry events left pending in Outbox
export async function retryPendingEvents() {
  if (!channel) {
    throw new Error("RabbitMQ channel is not connected");
  }

  const pendingEvents = getPendingOutboxEvents();

  console.log(
    "Pending Outbox events:",
    pendingEvents.length
  );

  for (const eventData of pendingEvents) {
    try {
      await publishToRabbitMQ(eventData);

      removeOutboxEvent(eventData.id);

      console.log("Recovered Outbox event:", eventData.id);
    } catch (error) {
      console.error(
        "Outbox retry failed:",
        eventData.id,
        error
      );
    }
  }
}

// Test RabbitMQ connection and publishing
export async function testRabbitMQ() {
  await publishEvent("BLINKUT_TEST_EVENT", {
    message: "RabbitMQ event test successful"
  });
}
