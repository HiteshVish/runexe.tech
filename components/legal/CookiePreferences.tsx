"use client";

import { useState } from "react";

const THEME_KEY = "runexe-theme";
const INVOICE_KEYS = ["runexe-invoice-profile", "runexe-invoice-last-number"];

function applySystemTheme() {
  const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
}

export default function CookiePreferences() {
  const [message, setMessage] = useState("");

  function clearTheme() {
    try {
      localStorage.removeItem(THEME_KEY);
      applySystemTheme();
      setMessage("Saved theme removed. This browser will follow the system appearance until you choose again.");
    } catch {
      setMessage("This browser blocked local storage, so the theme could not be changed.");
    }
  }

  function clearInvoice() {
    try {
      for (const key of INVOICE_KEYS) localStorage.removeItem(key);
      setMessage("Saved invoice profile and last invoice number were removed from this browser.");
    } catch {
      setMessage("This browser blocked local storage, so the invoice data could not be removed.");
    }
  }

  return (
    <div id="cookies">
      <div className="legal-actions">
        <button type="button" onClick={clearTheme}>
          Use system theme
        </button>
        <button type="button" onClick={clearInvoice}>
          Clear saved invoice details
        </button>
      </div>
      <p className="legal-status" role="status">
        {message}
      </p>
    </div>
  );
}
