const crypto = require("crypto");

const BASE_URL = "http://localhost:3000";
const SECRET = "whsec_aiopen_r2_test";

async function runTest() {
  console.log("STEP 1: Joining flash sale queue");

  const customerId = `webhook-test-${Date.now()}`;

  const joinResponse = await fetch(`${BASE_URL}/api/flashsale/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ customerId })
  });

  const joinData = await joinResponse.json();
  console.log("Queue:", joinData);

  if (joinData.status !== "ADMITTED") {
    throw new Error("Customer not admitted. Reset queue and retry.");
  }

  console.log("STEP 2: Reserving stock");

  const reservationResponse = await fetch(
    `${BASE_URL}/api/inventory/reserve`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID()
      },
      body: JSON.stringify({
        storeId: "S001",
        productId: "P001",
        qty: 1,
        queueToken: joinData.queueToken
      })
    }
  );

  const reservation = await reservationResponse.json();
  console.log("Reservation:", reservation);

  if (!reservationResponse.ok) {
    throw new Error("Reservation failed");
  }

  console.log("STEP 3: Creating order");

  const checkoutResponse = await fetch(`${BASE_URL}/api/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID()
    },
    body: JSON.stringify({
      reservation_id: reservation.reservationId
    })
  });

  const order = await checkoutResponse.json();
  console.log("Order:", order);

  if (!checkoutResponse.ok) {
    throw new Error("Checkout failed");
  }

  console.log("STEP 4: Creating signed payment webhook");

  const timestamp = Math.floor(Date.now() / 1000);

  const body = JSON.stringify({
    order_id: order.id,
    status: "paid"
  });

  const signature = crypto
    .createHmac("sha256", SECRET)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  console.log("STEP 5: Sending webhook");

  const webhookResponse = await fetch(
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

  const result = await webhookResponse.json();

  console.log("Webhook HTTP:", webhookResponse.status);
  console.log("Webhook result:", result);

  if (!webhookResponse.ok) {
    throw new Error("Webhook failed");
  }

  if (result.order_status !== "CONFIRMED") {
    throw new Error("Order was not confirmed");
  }

  console.log("\nWEBHOOK TEST: PASS");
}

runTest().catch(error => {
  console.error("\nWEBHOOK TEST: FAIL");
  console.error(error.message);
  process.exit(1);
});