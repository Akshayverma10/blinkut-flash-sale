
const BASE_URL = "http://localhost:3000";

const STORE_ID = "S001";
const PRODUCT_ID = "LOADTEST-P100";
const STOCK = 100;
const USERS = 100;

async function api(path, options = {}) {
  const start = performance.now();

  try {
    const response = await fetch(`${BASE_URL}${path}`, options);

    let data;
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    return {
      status: response.status,
      data,
      latency: performance.now() - start
    };
  } catch (error) {
    return {
      status: 0,
      data: { error: error.message },
      latency: performance.now() - start
    };
  }
}

async function post(path, body, headers = {}) {
  return api(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers
    },
    body: JSON.stringify(body)
  });
}

function percentile(values, percent) {
  if (values.length === 0) return 0;

  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil(percent / 100 * sorted.length) - 1;

  return sorted[Math.max(0, index)];
}

function report(name, results) {
  const latencies = results.map(r => r.latency);

  const success = results.filter(
    r => r.status >= 200 && r.status < 300
  );

  const errors = results.filter(
    r => r.status === 0 || r.status >= 500
  );

  const duration = latencies.reduce((a, b) => a + b, 0);

  console.log(`\n--- ${name} ---`);
  console.log("Requests:", results.length);
  console.log("Successful:", success.length);
  console.log("Errors:", errors.length);
  console.log("Average latency:", 
    (duration / Math.max(1, results.length)).toFixed(2), "ms");
  console.log("p95 latency:", percentile(latencies, 95).toFixed(2), "ms");
}

async function runLoadTest() {
  console.log("\n=== BLINKUT 100 USER LOAD TEST ===");

  console.log("\nStep 1: Resetting queue...");

  const reset = await post("/api/flashsale/reset", {});

  if (reset.status !== 200) {
    console.log("Queue reset failed:", reset);
    console.log("Check ENABLE_QUEUE_RESET and backend.");
    return;
  }

  console.log("Queue reset successful.");

  console.log("\nStep 2: Setting up test stock...");

  const setup = await post("/api/eval/setup", {
    store_id: STORE_ID,
    product_id: PRODUCT_ID,
    stock: STOCK,
    users: USERS
  });

  if (setup.status !== 200) {
    console.log("Setup failed:", setup);
    return;
  }

  console.log("Test stock ready:", STOCK);

  console.log("\nStep 3: Joining 100 users simultaneously...");

  const start = performance.now();

  const queueResults = await Promise.all(
    Array.from({ length: USERS }, (_, i) =>
      post("/api/flashsale/join", {
        customerId: `load100-${Date.now()}-${i}`
      })
    )
  );

  const queueDuration = performance.now() - start;

  const admitted = queueResults.filter(
    r => [200, 201].includes(r.status) &&
         r.data.status === "ADMITTED"
  );

  const waiting = queueResults.filter(
    r => [200, 201].includes(r.status) &&
         r.data.status === "WAITING"
  );

  console.log("Total joined:", queueResults.length);
  console.log("Admitted:", admitted.length);
  console.log("Waiting:", waiting.length);
  console.log("Queue join duration:", queueDuration.toFixed(2), "ms");
  console.log("Queue join RPS:",
    (USERS / (queueDuration / 1000)).toFixed(2));

  report("QUEUE JOIN PERFORMANCE", queueResults);

  console.log("\nStep 4: Reserving stock for admitted users...");

  const reservationStart = performance.now();

  const reservations = await Promise.all(
    admitted.map((user, i) =>
      post(
        "/api/inventory/reserve",
        {
          storeId: STORE_ID,
          productId: PRODUCT_ID,
          qty: 1,
          queueToken: user.data.queueToken
        },
        {
          "Idempotency-Key": `load100-reserve-${Date.now()}-${i}`
        }
      )
    )
  );

  const reservationDuration =
    performance.now() - reservationStart;

  report("RESERVATION PERFORMANCE", reservations);

  const successful = reservations.filter(
    r => r.status === 200
  );

  const soldOut = reservations.filter(
    r => r.status === 409
  );

  const rateLimited = reservations.filter(
    r => r.status === 429
  );

  const errors = reservations.filter(
    r => ![200, 409, 429].includes(r.status)
  );

  const stockCheck = await api(
    `/api/inventory/${STORE_ID}/${PRODUCT_ID}`
  );

  const remainingStock = Number(stockCheck.data.stock);

  console.log("\n=== FINAL LOAD TEST REPORT ===");
  console.log("Total queue users:", USERS);
  console.log("Admitted users:", admitted.length);
  console.log("Waiting users:", waiting.length);
  console.log("Reservation requests:", reservations.length);
  console.log("Successful reservations:", successful.length);
  console.log("Sold out:", soldOut.length);
  console.log("Rate limited:", rateLimited.length);
  console.log("Unexpected errors:", errors.length);
  console.log("Reservation duration:", reservationDuration.toFixed(2), "ms");
  console.log("Remaining stock:", remainingStock);

  const oversold = remainingStock < 0;

  console.log("Overselling:", oversold ? "FAILED" : "NOT DETECTED");

  console.log(
    "Stock consistency:",
    successful.length + remainingStock === STOCK
      ? "PASS"
      : "CHECK REQUIRED"
  );

  console.log("\nQueue status distribution:");
  console.log("ADMITTED:", admitted.length);
  console.log("WAITING:", waiting.length);

  console.log("\n=== TEST COMPLETE ===");
}

runLoadTest().catch(console.error);
