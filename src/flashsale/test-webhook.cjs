const crypto = require("crypto");

const secret = "whsec_aiopen_r2_test";
const timestamp = Math.floor(Date.now() / 1000);

const body = JSON.stringify({
  orderId: "32c9af5d-7884-45a3-8cf6-f8e7edbcb582",
  paymentStatus: "SUCCESS"
});

const signature = crypto
  .createHmac("sha256", secret)
  .update(`${timestamp}.${body}`)
  .digest("hex");

fetch("http://localhost:3000/api/payments/webhook", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Signature": `t=${timestamp},v1=${signature}`
  },
  body
})
  .then(res => res.json())
  .then(data => console.log(data))
  .catch(err => console.error(err));