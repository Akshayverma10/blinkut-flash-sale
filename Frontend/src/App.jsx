
import { useEffect, useState } from "react";

const API = "http://localhost:3000";

const icons = {
  P001: "📱",
  P002: "🎧",
  P003: "⌚"
};

function App() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [customerId] = useState(
    () => "BLINKUT-" + Math.random().toString(36).slice(2, 10).toUpperCase()
  );

  const [queue, setQueue] = useState(null);
  const [busy, setBusy] = useState(false);
  const [resettingQueue, setResettingQueue] = useState(false);
  const [queueStats, setQueueStats] = useState(null);
  const [message, setMessage] = useState("");
  const [reservation, setReservation] = useState(null);
  const [order, setOrder] = useState(null);

  // Manual order tracking
  const [trackingOrderId, setTrackingOrderId] = useState("");
  const [trackingOrder, setTrackingOrder] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState("");

  useEffect(() => {
    fetchProducts();
    fetchQueueStats();

    const statsInterval = window.setInterval(fetchQueueStats, 5000);
    return () => window.clearInterval(statsInterval);
  }, []);

  useEffect(() => {
    const queueToken = queue?.queueToken;

    if (!queueToken || queue.status !== "WAITING") return;

    let isActive = true;

    async function refreshQueueStatus() {
      try {
        const response = await fetch(
          `${API}/api/flashsale/status/${encodeURIComponent(queueToken)}`,
          { cache: "no-store" }
        );

        if (!response.ok) return;

        const data = await response.json();

        if (!isActive || data.queueToken !== queueToken) return;

        setQueue((currentQueue) => {
          if (!currentQueue || currentQueue.queueToken !== queueToken) {
            return currentQueue;
          }
          return { ...currentQueue, ...data };
        });

        if (data.status === "ADMITTED") {
          setMessage("You're admitted to the flash sale! You can now reserve a product.");
        }

        fetchQueueStats();
      } catch {
        // Ignore temporary network errors.
      }
    }

    refreshQueueStatus();

    const intervalId = window.setInterval(refreshQueueStatus, 3000);

    return () => {
      isActive = false;
      window.clearInterval(intervalId);
    };
  }, [queue?.queueToken, queue?.status]);

  async function fetchProducts() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API}/api/catalog/stores/S001/products`);

      if (!response.ok) throw new Error("Could not load products");

      const data = await response.json();
      setProducts(data.products || []);
    } catch {
      setError("Backend connection failed. Make sure Blinkut server is running on port 3000.");
    } finally {
      setLoading(false);
    }
  }

  async function fetchQueueStats() {
    try {
      const response = await fetch(`${API}/api/flashsale/stats`, {
        cache: "no-store"
      });

      if (!response.ok) return;

      const data = await response.json();
      setQueueStats(data);
    } catch {
      // Stats are optional.
    }
  }

  async function resetQueueFromUI() {
    const confirmed = window.confirm(
      "Reset the flash sale queue? All current waiting and admitted queue sessions will be cleared."
    );

    if (!confirmed) return;

    try {
      setResettingQueue(true);
      setMessage("");

      const response = await fetch(`${API}/api/flashsale/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || data.error || "Queue reset failed.");
        return;
      }

      setQueue(null);
      setReservation(null);
      setOrder(null);

      setMessage("Flash sale queue successfully reset! Ready for a fresh demo.");
      await fetchQueueStats();
    } catch {
      setMessage("Could not connect to queue reset API.");
    } finally {
      setResettingQueue(false);
    }
  }

  async function joinFlashSale() {
    try {
      setBusy(true);
      setMessage("");
      setReservation(null);
      setOrder(null);

      const response = await fetch(`${API}/api/flashsale/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId })
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || data.error || "Could not join flash sale.");
        return null;
      }

      setQueue(data);

      setMessage(
        data.status === "WAITING"
          ? `You're in the waiting queue. Position: ${data.position}`
          : "You're admitted to the flash sale!"
      );

      await fetchQueueStats();
      return data;
    } catch {
      setMessage("Could not connect to flash sale queue.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function reserveProduct(product) {
    try {
      setBusy(true);
      setMessage("");
      setReservation(null);
      setOrder(null);

      let currentQueue = queue;

      if (!currentQueue?.queueToken) {
        const joinResponse = await fetch(`${API}/api/flashsale/join`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ customerId })
        });

        const joinData = await joinResponse.json();

        if (!joinResponse.ok) {
          setMessage(joinData.message || joinData.error || "Could not join flash sale.");
          return;
        }

        currentQueue = joinData;
        setQueue(joinData);
      }

      if (currentQueue.status !== "ADMITTED") {
        setMessage(
          `Queue status: ${currentQueue.status}. Please wait for admission before reserving.`
        );
        return;
      }

      const idempotencyKey = `${customerId}-${product.id}-${Date.now()}`;

      const reserveResponse = await fetch(`${API}/api/inventory/reserve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey
        },
        body: JSON.stringify({
          storeId: "S001",
          productId: product.id,
          qty: 1,
          queueToken: currentQueue.queueToken
        })
      });

      const reserveData = await reserveResponse.json();

      if (!reserveResponse.ok) {
        setMessage(reserveData.message || reserveData.error || "Reservation failed.");
        return;
      }

      setReservation(reserveData);
      setMessage("Stock reserved. Creating your checkout order...");

      await fetchProducts();

      const checkoutResponse = await fetch(`${API}/api/checkout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `checkout-${reserveData.reservationId}`
        },
        body: JSON.stringify({
          reservation_id: reserveData.reservationId
        })
      });

      const checkoutData = await checkoutResponse.json();

      if (!checkoutResponse.ok) {
        setMessage(
          `Stock reserved, but checkout failed: ${
            checkoutData.message || checkoutData.error || "Unknown error"
          }`
        );
        return;
      }

      setOrder(checkoutData);
      setTrackingOrderId(checkoutData.id || checkoutData.order_id || "");
      setMessage("Reservation successful! Your checkout order has been created.");
      await fetchQueueStats();
    } catch (error) {
      console.error("Checkout / reservation error:", error);
      setMessage("Request failed. Please check the backend connection.");
    } finally {
      setBusy(false);
    }
  }

  // Manual order ID tracking: fetches real order status from backend
  async function trackOrder() {
    const orderId = trackingOrderId.trim();

    if (!orderId) {
      setTrackingError("Please enter an Order ID.");
      setTrackingOrder(null);
      return;
    }

    try {
      setTrackingLoading(true);
      setTrackingError("");
      setTrackingOrder(null);

      const response = await fetch(
        `${API}/api/orders/${encodeURIComponent(orderId)}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        setTrackingError(data.error || data.message || "Order not found.");
        return;
      }

      setTrackingOrder(data);

      // Also update checkout order if it is the same order
      if ((order?.id || order?.order_id) === orderId) {
        setOrder((currentOrder) => ({
          ...currentOrder,
          ...data,
          id: orderId
        }));
      }
    } catch {
      setTrackingError("Could not connect to order tracking API. Check backend server.");
    } finally {
      setTrackingLoading(false);
    }
  }

  return (
    <div className="app">
      <header className="navbar">
        <a className="logo" href="#">
          <span className="logo-mark">B</span>
          blinkut<span className="logo-dot">.</span>
        </a>

        <nav>
          <a href="#products">Products</a>
          <a href="#flashsale">Flash Sale</a>
          <a href="#queue">Queue</a>
          <a href="#tracking">Track Order</a>
        </nav>

        <button className="nav-button" onClick={joinFlashSale} disabled={busy}>
          Join Sale <span>→</span>
        </button>
      </header>

      <main>
        <section className="hero" id="flashsale">
          <div className="hero-content">
            <div className="eyebrow">
              <span className="live-dot"></span>
              BLINKUT FLASH SALE
            </div>

            <h1>
              Big deals.
              <br />
              <span>Small window.</span>
            </h1>

            <p>
              The products you want. The prices you love.
              <br />
              But only while stocks last.
            </p>

            <a className="hero-button" href="#products">
              Explore Deals <span>↓</span>
            </a>

            <div className="hero-stats">
              <div>
                <strong>Limited</strong>
                <span>Stock Availability</span>
              </div>
              <div>
                <strong>Real-time</strong>
                <span>Inventory System</span>
              </div>
              <div>
                <strong>Fair Access</strong>
                <span>Virtual Queue</span>
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <div className="hero-glow"></div>
            <div className="sale-tag">
              SALE
              <br />
              <b>LIVE</b>
            </div>
            <div className="hero-phone">📱</div>
            <div className="floating-card card-top">
              <span className="live-dot"></span>
              Flash Sale Live
            </div>
            <div className="floating-card card-bottom">
              <span>⚡</span>
              Limited stock. Act fast.
            </div>
          </div>
        </section>

        <section className="trust-strip">
          <div><span>⚡</span> Fast reservations</div>
          <div><span>🔒</span> Secure checkout flow</div>
          <div><span>📦</span> Live inventory</div>
          <div><span>🎯</span> Fair queue admission</div>
        </section>

        <section className="products-section" id="products">
          <div className="section-heading">
            <div>
              <div className="eyebrow">THE HOTTEST PICKS</div>
              <h2>
                Today's <span>deals.</span>
              </h2>
              <p>Premium products. Limited quantities. Don't miss out.</p>
            </div>

            <button className="refresh-button" onClick={fetchProducts} disabled={busy}>
              ↻ Refresh Stock
            </button>
          </div>

          {loading && <div className="status-box">Loading Blinkut products...</div>}

          {error && (
            <div className="status-box error-box">
              {error}
              <button onClick={fetchProducts}>Retry</button>
            </div>
          )}

          {!loading && !error && (
            <div className="product-grid">
              {products.map((product) => (
                <div className="product-card" key={product.id}>
                  <div className="product-image">
                    <span className="product-badge">FLASH DEAL</span>
                    <div className="product-emoji">{icons[product.id] || "🛍️"}</div>
                    <div className="image-glow"></div>
                  </div>

                  <div className="product-info">
                    <div className="product-category">BLINKUT EXCLUSIVE</div>
                    <h3>{product.name}</h3>

                    <div className="price-row">
                      <strong>₹{Number(product.price).toLocaleString("en-IN")}</strong>
                      <span className="stock-label">
                        {product.stock > 0 ? `${product.stock} in stock` : "Sold out"}
                      </span>
                    </div>

                    <div className="stock-track">
                      <div
                        className="stock-fill"
                        style={{ width: `${Math.min(Number(product.stock) * 2, 100)}%` }}
                      ></div>
                    </div>

                    <button
                      className="buy-button"
                      disabled={busy || product.stock <= 0}
                      onClick={() => reserveProduct(product)}
                    >
                      {product.stock <= 0
                        ? "Sold Out"
                        : busy
                        ? "Processing..."
                        : "Reserve & Checkout"}
                      <span>→</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="queue-section" id="queue">
          <div className="queue-copy">
            <div className="eyebrow">FAIR ACCESS FOR EVERYONE</div>

            <h2>
              Skip the chaos.
              <br />
              <span>Join the queue.</span>
            </h2>

            <p>
              Blinkut manages flash sale traffic through a virtual queue.
              Get admitted before making a stock reservation.
            </p>

            <button className="hero-button" onClick={joinFlashSale} disabled={busy}>
              {busy ? "Please wait..." : "Join Flash Sale Queue"}
              <span>→</span>
            </button>
          </div>

          <div className="queue-panel">
            <div className="queue-panel-header">
              <span>QUEUE CONTROL</span>
              <span className="system-online"><i></i> SYSTEM ONLINE</span>
            </div>

            <div className="queue-icon">⏳</div>
            <h3>{queue?.status || "Waiting for you"}</h3>

            <p>
              {queue
                ? queue.status === "ADMITTED"
                  ? "You're admitted. You can now reserve a product."
                  : `Your queue position: ${queue.position ?? "Waiting"}`
                : "Join the sale queue to access limited inventory."}
            </p>

            <div className="queue-detail">
              <span>Customer ID</span>
              <strong>{customerId}</strong>
            </div>

            {queue?.queueToken && (
              <div className="queue-detail">
                <span>Queue Token</span>
                <strong className="token">{queue.queueToken}</strong>
              </div>
            )}

            <div className="queue-detail">
              <span>Access Status</span>
              <strong className={queue?.status === "ADMITTED" ? "green" : ""}>
                {queue?.status || "NOT JOINED"}
              </strong>
            </div>

            <div className="queue-detail">
              <span>Admitted Customers</span>
              <strong>{queueStats?.admitted ?? 0}</strong>
            </div>

            <div className="queue-detail">
              <span>Waiting Customers</span>
              <strong>{queueStats?.waiting ?? 0}</strong>
            </div>

            <button className="refresh-button" onClick={fetchQueueStats} disabled={resettingQueue}>
              ↻ Refresh Queue Stats
            </button>

            <button
              className="buy-button"
              onClick={resetQueueFromUI}
              disabled={resettingQueue || busy}
              style={{ marginTop: "12px", background: "#b42318" }}
            >
              {resettingQueue ? "Resetting Queue..." : "Reset Queue (Demo Admin)"}
              <span>↻</span>
            </button>

            <p style={{ fontSize: "12px", marginTop: "10px", opacity: 0.7 }}>
              Demo control: clears waiting and admitted queue sessions.
            </p>
          </div>
        </section>

        {(message || reservation || order) && (
          <div className="result-panel">
            <div className="result-icon">{order ? "✓" : "ℹ"}</div>

            <div>
              <strong>
                {order
                  ? "Checkout Order Created"
                  : reservation
                  ? "Reservation Successful"
                  : "Blinkut Response"}
              </strong>

              <p>{message}</p>

              {reservation && (
                <p>
                  Reservation ID: <code>{reservation.reservationId}</code>
                  <br />
                  Remaining stock: <strong>{reservation.remaining}</strong>
                </p>
              )}

              {order && (
                <div className="order-details">
                  <p>
                    Order ID: <code>{order.id || order.order_id}</code>
                    <br />
                    Order Status: <strong>{order.status}</strong>
                  </p>

                  <button
                    className="buy-button"
                    onClick={() => {
                      setTrackingOrderId(order.id || order.order_id || "");
                      document.getElementById("tracking")?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    Track This Order <span>→</span>
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={() => {
                setMessage("");
                setReservation(null);
                setOrder(null);
              }}
            >
              ×
            </button>
          </div>
        )}

        {/* Manual Order Tracking */}
        <section className="queue-section" id="tracking" style={{ marginTop: "35px" }}>
          <div className="queue-copy">
            <div className="eyebrow">ORDER MANAGEMENT</div>

            <h2>
              Track your <span>order.</span>
            </h2>

            <p>
              Enter your Order ID to check its latest status.
            </p>

            <input
              type="text"
              value={trackingOrderId}
              onChange={(e) => setTrackingOrderId(e.target.value)}
              placeholder="Enter Order ID"
              style={{
                width: "100%",
                maxWidth: "450px",
                padding: "15px",
                margin: "15px 0",
                borderRadius: "10px",
                border: "1px solid #555",
                background: "#151515",
                color: "#fff",
                fontSize: "14px"
              }}
            />

            <button
              className="hero-button"
              onClick={trackOrder}
              disabled={trackingLoading}
            >
              {trackingLoading ? "Checking Order..." : "Track Order"}
              <span>→</span>
            </button>
          </div>

          <div className="queue-panel">
            <div className="queue-panel-header">
              <span>ORDER TRACKING</span>
              <span className="system-online"><i></i> LIVE API</span>
            </div>

            <div className="queue-icon">📦</div>

            {trackingLoading && <h3>Checking Order Status...</h3>}

            {trackingError && (
              <p style={{ color: "#ff6b6b" }}>{trackingError}</p>
            )}

            {trackingOrder && (
              <>
                <h3>{trackingOrder.status || trackingOrder.order_status || "Status unavailable"}</h3>

                <div className="queue-detail">
                  <span>Order ID</span>
                  <strong className="token">
                    {trackingOrder.id || trackingOrder.order_id || trackingOrderId}
                  </strong>
                </div>

                <div className="queue-detail">
                  <span>Current Status</span>
                  <strong className="green">
                    {trackingOrder.status || trackingOrder.order_status}
                  </strong>
                </div>

                <p style={{ fontSize: "12px", marginTop: "12px", opacity: 0.7 }}>
                  Status is retrieved directly from the Blinkut backend.
                </p>
              </>
            )}

            {!trackingOrder && !trackingLoading && !trackingError && (
              <p>Enter an Order ID and click Track Order to see its status.</p>
            )}
          </div>
        </section>
      </main>

      <footer>
        <a className="logo footer-logo" href="#">
          <span className="logo-mark">B</span>
          blinkut<span className="logo-dot">.</span>
        </a>

        <p>Built for the rush. Engineered for fairness.</p>
        <span>© 2026 Blinkut Flash Sale</span>
      </footer>
    </div>
  );
}

export default App;
