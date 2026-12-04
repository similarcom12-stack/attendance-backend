const express = require("express");
const cors = require("cors");
const puppeteer = require("puppeteer");

const app = express();
app.use(cors());
app.use(express.json());

const PORTAL_URL = "https://script.google.com/macros/s/AKfycby36cZoR7DPCNyMd7JF6Fx__dRbfM5BxUnoUZnAQTgGVnAyFkvkUqaibprU3eMkNgfl/exec";

app.get("/", (req, res) => {
  res.send("Attendance Auto-Fetch Server is Running!");
});

app.get("/fetch", async (req, res) => {
  const empCode = (req.query.code || "").trim().toUpperCase();
  if (!empCode) {
    return res.status(400).json({ success: false, error: "Employee code missing" });
  }

  let browser;
  try {
    browser = await puppeteer.launch({
      headless: "new",
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--single-process"
      ]
    });

    const page = await browser.newPage();
    await page.goto(PORTAL_URL, { waitUntil: "networkidle2", timeout: 45000 });

    // Google Apps Script iframe-এর ভেতর ইনপুট বক্স খোঁজা
    let targetFrame = null;
    for (let attempt = 0; attempt < 15; attempt++) {
      for (const frame of page.frames()) {
        const hasInput = await frame.$("input[type='text'], input:not([type='hidden'])").catch(() => null);
        if (hasInput) {
          targetFrame = frame;
          break;
        }
      }
      if (targetFrame) break;
      await new Promise(r => setTimeout(r, 1000));
    }

    if (!targetFrame) {
      throw new Error("Portal input box not found (Login might be required).");
    }

    // Employee Code টাইপ করা
    const inputSelector = "input[type='text'], input:not([type='hidden'])";
    await targetFrame.click(inputSelector, { clickCount: 3 });
    await targetFrame.type(inputSelector, empCode);

    // Submit / Search বাটনে ক্লিক করা (বা Enter চাপা)
    const btn = await targetFrame.$("button, input[type='submit']");
    if (btn) {
      await btn.click();
    } else {
      await targetFrame.keyboard.press("Enter");
    }

    // ডাটা লোড হওয়ার জন্য অপেক্ষা করা
    await new Promise(r => setTimeout(r, 5000));

    // পেজের সব টেক্সট কপি করা
    const extractedText = await targetFrame.evaluate(() => document.body.innerText);

    await browser.close();
    return res.json({ success: true, text: extractedText });

  } catch (err) {
    if (browser) await browser.close();
    return res.status(500).json({ success: false, error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
