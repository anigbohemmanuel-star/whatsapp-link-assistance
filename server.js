
const express = require("express");
const helmet = require("helmet");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const PRICE = 10000;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "WhatsApp Link Assistance" });
});

app.post("/api/pay", async (req, res) => {
  try {
    const { name, email } = req.body || {};

    if (
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 80 ||
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      return res.status(400).json({ error: "Enter a valid name and email." });
    }

    if (!process.env.PAYSTACK_SECRET_KEY) {
      return res.status(503).json({ error: "Payment service is not configured yet." });
    }

    const baseUrl = process.env.BASE_URL || `https://${req.get("host")}`;

    const payment = await fetch(
      "https://api.paystack.co/transaction/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: email.trim(),
          amount: PRICE,
          currency: "USD",
          callback_url: `${baseUrl}/payment/callback`,
          metadata: {
            customer_name: name.trim(),
            service: "Independent technical support",
            description: "Guided technical assistance"
          }
        })
      }
    );

    const result = await payment.json();

    if (!payment.ok || !result.status || !result.data?.authorization_url) {
      return res.status(502).json({ error: "Unable to start checkout." });
    }

    res.json({ checkoutUrl: result.data.authorization_url });
  } catch (error) {
    console.error("Payment initialization failed:", error.message);
    res.status(500).json({ error: "Payment could not be started." });
  }
});

app.get("/payment/callback", async (req, res) => {
  const reference = req.query.reference;

  if (typeof reference !== "string" || !process.env.PAYSTACK_SECRET_KEY) {
    return res.status(400).send("Unable to verify payment.");
  }

  try {
    const verification = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`
        }
      }
    );

    const result = await verification.json();
    const transaction = result.data;

    const paid =
      verification.ok &&
      result.status === true &&
      transaction?.status === "success" &&
      transaction.amount === PRICE &&
      transaction.currency === "USD";

    if (!paid) {
      return res.status(402).send(
        "<h1>Payment not confirmed</h1><p>Please contact support if you believe you paid.</p>"
      );
    }

    res.send(
      "<h1>Payment successful</h1><p>Your $100 USD payment has been verified. Our team will follow up about your independent technical-support request.</p>"
    );
  } catch (error) {
    console.error("Payment verification failed:", error.message);
    res.status(500).send("Payment verification is temporarily unavailable.");
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
