"use client";

import { useState } from "react";

export default function NewsletterForm() {
  const [done, setDone] = useState(false);

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          e.currentTarget.reset();
          setDone(true);
        }}
      >
        <label htmlFor="bl-news-email" className="sr-only">
          Email address
        </label>
        <input id="bl-news-email" type="email" name="email" placeholder="you@company.com" required autoComplete="email" />
        <button type="submit" className="bl-btn bl-btn--primary">
          Subscribe
        </button>
      </form>
      <p className={`bl-note${done ? " is-ok" : ""}`} role="status">
        {done
          ? "Subscribed! Watch your inbox for the next RunExe Intelligence briefing."
          : "No spam. Unsubscribe anytime. Engineering-grade insights only."}
      </p>
    </>
  );
}
