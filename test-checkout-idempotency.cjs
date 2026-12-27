
const crypto = require("crypto");

const BASE_URL = "http://localhost:3000";

async function post(path, body, key) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": key
    },
    body: JSON.stringify(body)
  });

  return {
    status: response.status,
    data: await response.json()
  };
}

async function test() {
  const key = crypto.randomUUID();

  console.log("STEP 1: Joining queue");

  const queueResponse = await post(
    "/api/flashsale/join",
    { customerId: `idempotency-${Date.now()}` },
    crypto.randomUUID()
  );

  const queue = queueResponse.data;

  if (!queue.queueToken || queue.status !== "ADMITTED") {
    throw new Error("Queue admission failed");
  }

  console.log("STEP 2: Reserving stock");

  const reservationResponse = await post(
    "/api/inventory/reserve",
    {
      storeId: "S001",
      productId: "P001",
      qty: 1,
      queueToken: queue.queueToken
    },
    crypto.randomUUID()
  );

  const reservationId = reservationResponse.data.reservationId;

  if (reservationResponse.status !== 200 || !reservationId) {
    throw new Error("Reservation failed");
  }

  console.log("Reservation:", reservationId);

  console.log("STEP 3: First checkout request");

  const first = await post(
    "/api/checkout",
    { reservation_id: reservationId },
    key
  );

  console.log("First response:", first);

  console.log("STEP 4: Duplicate checkout request");

  const second = await post(
    "/api/checkout",
    { reservation_id: reservationId },
    key
  );

  console.log("Second response:", second);

  const passed =
    first.status === 201 &&
    second.status === 200 &&
    first.data.order_id === second.data.order_id;

  console.log("\nIDEMPOTENCY RESULT:", passed ? "PASS" : "FAIL");
  console.log("Same order ID:", first.data.order_id === second.data.order_id);
}

test().catch(error => console.error("TEST FAILED:", error.message));
