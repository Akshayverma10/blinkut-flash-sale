
const crypto = require("crypto");

const BASE_URL = "http://localhost:3000";
const SECRET = "whsec_aiopen_r2_test";

async function post(path, body, headers = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers
    },
    body: JSON.stringify(body)
  });

  const data = await response.json();

  console.log(`\n${path} → HTTP ${response.status}`);
  console.log(data);

  if (!response.ok) {
    throw new Error(`Request failed: ${JSON.stringify(data)}`);
  }

  return data;
}

async function test() {
  // 1. Join queue
  console.log("\nSTEP 1: Joining queue");

  const queue = await post("/api/flashsale/join", {
    customerId: `payment-test-${Date.now()}`
  });

  if (queue.status !== "ADMITTED" || !queue.queueToken) {
    throw new Error("Customer not admitted. Reset/wait for queue before retrying.");
  }

  // 2. Reserve stock
  console.log("\nSTEP 2: Reserving stock");

  const reservation = await post(
    "/api/inventory/reserve",
    {
      storeId: "S001",
      productId: "P001",
      qty: 1,
      queueToken: queue.queueToken
    },
    {
      "Idempotency-Key": crypto.randomUUID()
    }
  );

  const reservationId =
    reservation.reservationId ||
    reservation.reservation_id ||
    reservation.reservation?.reservation_id;

  if (!reservationId) {
    throw new Error("Reservation ID missing in response.");
  }

  // 3. Create checkout order
  console.log("\nSTEP 3: Creating checkout order");

  const checkout = await post(
    "/api/checkout",
    { reservation_id: reservationId },
    { "Idempotency-Key": crypto.randomUUID() }
  );

  const orderId =
    checkout.order?.id ||
    checkout.order?.order_id ||
    checkout.orderId ||
    checkout.order_id ||
    checkout.id;

  if (!orderId) {
    console.log("Checkout response:", checkout);
    throw new Error("Order ID missing. Check checkout response.");
  }

  // 4. Immediately send signed payment failure webhook
  console.log("\nSTEP 4: Sending payment failure webhook");

  const timestamp = Math.floor(Date.now() / 1000);

  const body = JSON.stringify({
    order_id: orderId,
    status: "failed"
  });

  const signature = crypto
    .createHmac("sha256", SECRET)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  const response = await fetch(
    `${BASE_URL}/api/payments/webhook`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Signature": `t=${timestamp},v1=${signature}`
      },
      body
    }
  );

  console.log("\nWEBHOOK RESULT:", response.status);
  console.log(await response.json());

  console.log("\nTEST IDS:");
  console.log({ reservationId, orderId });
}

test().catch(error => {
  console.error("\nTEST FAILED:", error.message);
});
