import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

export interface OutboxEvent {
  id: string;
  event: string;
  data: object;
  timestamp: string;
}

const outboxFile = path.join(
  process.cwd(),
  "outbox.json"
);

function readOutbox(): OutboxEvent[] {
  if (!fs.existsSync(outboxFile)) {
    return [];
  }

  return JSON.parse(
    fs.readFileSync(outboxFile, "utf8")
  );
}

export function saveOutboxEvent(
  event: string,
  data: object
): OutboxEvent {
  const events = readOutbox();

  const newEvent: OutboxEvent = {
    id: randomUUID(),
    event,
    data,
    timestamp: new Date().toISOString()
  };

  events.push(newEvent);

  fs.writeFileSync(
    outboxFile,
    JSON.stringify(events, null, 2)
  );

  console.log("Outbox event saved:", newEvent.id);

  return newEvent;
}

export function getPendingOutboxEvents(): OutboxEvent[] {
  return readOutbox();
}

export function removeOutboxEvent(id: string): void {
  const events = readOutbox().filter(
    event => event.id !== id
  );

  fs.writeFileSync(
    outboxFile,
    JSON.stringify(events, null, 2)
  );

  console.log("Outbox event removed:", id);
}