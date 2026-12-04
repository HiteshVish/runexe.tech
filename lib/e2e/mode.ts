/**
 * Browser-test stand-ins for Testmail and Gemini.
 * Ignored on Vercel so a copied flag cannot mock production providers.
 */
export function e2eMocksEnabled(): boolean {
  return process.env.RUNEXE_E2E === "1" && !process.env.VERCEL;
}
