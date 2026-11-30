import Link from "next/link";

export default function CtaBand() {
  return (
    <section className="bl-cta" data-reveal>
      <div className="bl-cta-copy">
        <span className="bl-kicker">{"// Start executing"}</span>
        <h2>Your business has potential. Let&apos;s automate it.</h2>
        <p>
          From manual processes to intelligent systems, RunExe builds customised software and AI automation solutions
          designed around your business.
        </p>
      </div>
      <div className="bl-cta-actions">
        <Link href="/#contact" className="bl-btn bl-btn--primary">
          Book a Free Consultation
        </Link>
        <Link href="/#services" className="bl-btn bl-btn--ghost">
          Explore Our Services
        </Link>
      </div>
    </section>
  );
}
