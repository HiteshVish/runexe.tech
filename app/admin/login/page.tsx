import { Suspense } from "react";
import LoginForm from "@/components/admin/LoginForm";

export default function AdminLoginPage() {
  return (
    <main className="adm-login" id="content" tabIndex={-1}>
      <Suspense
        fallback={
          <div className="adm-login-shell">
            <div className="adm-login-main">
              <div className="adm-login-card">Loading…</div>
            </div>
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </main>
  );
}
