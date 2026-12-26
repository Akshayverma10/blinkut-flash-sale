
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

interface Notification {
  id: string;
  type: string;
  message: string;
  storeId: string;
  productId: string;
  createdAt: string;
}

const notificationFile = path.join(
  process.cwd(),
  "notifications.json"
);

function readNotifications(): Notification[] {
  if (!fs.existsSync(notificationFile)) {
    return [];
  }

  return JSON.parse(
    fs.readFileSync(notificationFile, "utf8")
  );
}

export function createStockNotification(
  storeId: string,
  productId: string,
  qty: number
) {
  const notifications = readNotifications();

  const notification: Notification = {
    id: randomUUID(),
    type: "STOCK_RESERVED",
    message: `${qty} units reserved for product ${productId} at store ${storeId}`,
    storeId,
    productId,
    createdAt: new Date().toISOString()
  };

  notifications.push(notification);

  fs.writeFileSync(
    notificationFile,
    JSON.stringify(notifications, null, 2)
  );

  console.log("Notification created:", notification);

  return notification;
}

export function getNotifications(): Notification[] {
  return readNotifications();
}
