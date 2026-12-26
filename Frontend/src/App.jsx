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
    () =>
      "BLINKUT-" +
      Math.random().toString(36).slice(2, 10).toUpperCase()
  );

  const [queue, setQueue] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reservation, setReservation] = useState(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  // Automatically refresh queue status every 3 seconds.
  useEffect(() => {
    const queueToken = queue?.queueToken;

    if (!queueToken || queue.status !== "WAITING") {
      return;
    }

    let isActive = true;

    async function refreshQueueStatus() {
      try {
        const response = await fetch(
          `${API}/api/flashsale/status/${encodeURIComponent(queueToken)}`,
          {
            cache: "no-store"
          }
        );

        if (!response.ok) {
          return;
        }

        const data = await response.json();

        if (!isActive || data.queueToken !== queueToken) {
          return;
        }

        setQueue((currentQueue) => {
          if (
            !currentQueue ||
            currentQueue.queueToken !== queueToken
          ) {
            return currentQueue;
          }

          return {
            ...currentQueue,
            ...data
          };
        });

        if (data.status === "ADMITTED") {
          setMessage(
            "You're admitted to the flash sale! You can now reserve a product."
          );
        }
      } catch {
        // Keep the current queue display during temporary network errors.
      }
    }

    refreshQueueStatus();

    const intervalId = window.setInterval(
      refreshQueueStatus,
      3000
    );

    return () => {
      isActive = false;
      window.clearInterval(intervalId);
    };
  }, [queue?.queueToken, queue?.status]);

  async function fetchProducts() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `${API}/api/catalog/stores/S001/products`
      );

      if (!response.ok) {
        throw new Error("Could not load products");
      }

      const data = await response.json();
      setProducts(data.products || []);
    } catch {
      setError(
        "Backend connection failed. Make sure Blinkut server is running on port 3000."
      );
    } finally {
      setLoading(false);
    }
  }

  async function joinFlashSale() {
    try {
      setBusy(true);
      setMessage("");
      setReservation(null);

      const response = await fetch(
        `${API}/api/flashsale/join`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            customerId
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(
          data.message ||
          data.error ||
          "Could not join flash sale."
        );
        return null;
      }

      setQueue(data);

      setMessage(
        data.status === "WAITING"
          ? `You're in the waiting queue. Position: ${data.position}`
          : "You're admitted to the flash sale!"
      );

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

      let currentQueue = queue;

      // Automatically join the queue if not already joined.
      if (!currentQueue?.queueToken) {
        const joinResponse = await fetch(
          `${API}/api/flashsale/join`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              customerId
            })
          }
        );

        const joinData = await joinResponse.json();

        if (!joinResponse.ok) {
          setMessage(
            joinData.message ||
            joinData.error ||
            "Could not join flash sale."
          );
          return;
        }

        currentQueue = joinData;
        setQueue(joinData);
      }

      // Check queue admission.
      if (currentQueue.status !== "ADMITTED") {
        setMessage(
          `Queue status: ${currentQueue.status}. Please wait for admission before reserving.`
        );
        return;
      }

      // Reserve inventory.
      const response = await fetch(
        `${API}/api/inventory/reserve`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key":
              `${customerId}-${product.id}-${Date.now()}`
          },
          body: JSON.stringify({
            storeId: "S001",
            productId: product.id,
            qty: 1,
            queueToken: currentQueue.queueToken
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(
          data.message ||
          data.error ||
          "Reservation failed."
        );
        return;
      }

      setReservation(data);

      setMessage(
        data.message || "Stock reserved successfully!"
      );

      await fetchProducts();
    } catch (error) {
      console.error("Reservation error:", error);

      setMessage(
        "Reservation request failed. Please check backend connection."
      );
    } finally {
      setBusy(false);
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
        </nav>

        <button
          className="nav-button"
          onClick={joinFlashSale}
          disabled={busy}
        >
          Join Sale <span>↗</span>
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

              <p>
                Premium products. Limited quantities. Don't miss out.
              </p>
            </div>

            <button
              className="refresh-button"
              onClick={fetchProducts}
              disabled={busy}
            >
              ↻ Refresh Stock
            </button>
          </div>

          {loading && (
            <div className="status-box">
              Loading Blinkut products...
            </div>
          )}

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
                    <span className="product-badge">
                      FLASH DEAL
                    </span>

                    <div className="product-emoji">
                      {icons[product.id] || "🛍️"}
                    </div>

                    <div className="image-glow"></div>
                  </div>

                  <div className="product-info">
                    <div className="product-category">
                      BLINKUT EXCLUSIVE
                    </div>

                    <h3>{product.name}</h3>

                    <div className="price-row">
                      <strong>
                        ₹{Number(product.price).toLocaleString("en-IN")}
                      </strong>

                      <span className="stock-label">
                        {product.stock > 0
                          ? `${product.stock} in stock`
                          : "Sold out"}
                      </span>
                    </div>

                    <div className="stock-track">
                      <div
                        className="stock-fill"
                        style={{
                          width: `${Math.min(
                            Number(product.stock) * 2,
                            100
                          )}%`
                        }}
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
                        : "Reserve Now"}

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
            <div className="eyebrow">
              FAIR ACCESS FOR EVERYONE
            </div>

            <h2>
              Skip the chaos.
              <br />
              <span>Join the queue.</span>
            </h2>

            <p>
              Blinkut manages flash sale traffic through a virtual queue.
              Get admitted before making a stock reservation.
            </p>

            <button
              className="hero-button"
              onClick={joinFlashSale}
              disabled={busy}
            >
              {busy
                ? "Please wait..."
                : "Join Flash Sale Queue"}

              <span>→</span>
            </button>
          </div>

          <div className="queue-panel">
            <div className="queue-panel-header">
              <span>QUEUE CONTROL</span>

              <span className="system-online">
                <i></i> SYSTEM ONLINE
              </span>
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

                <strong className="token">
                  {queue.queueToken}
                </strong>
              </div>
            )}

            <div className="queue-detail">
              <span>Access Status</span>

              <strong
                className={
                  queue?.status === "ADMITTED" ? "green" : ""
                }
              >
                {queue?.status || "NOT JOINED"}
              </strong>
            </div>
          </div>
        </section>

        {(message || reservation) && (
          <div className="result-panel">
            <div className="result-icon">
              {reservation ? "✓" : "ℹ"}
            </div>

            <div>
              <strong>
                {reservation
                  ? "Reservation successful"
                  : "Blinkut response"}
              </strong>

              <p>{message}</p>

              {reservation && (
                <p>
                  Reservation ID:{" "}
                  <code>{reservation.reservationId}</code>
                  <br />
                  Remaining stock:{" "}
                  <strong>{reservation.remaining}</strong>
                </p>
              )}
            </div>

            <button
              onClick={() => {
                setMessage("");
                setReservation(null);
              }}
            >
              ×
            </button>
          </div>
        )}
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