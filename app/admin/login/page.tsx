import { Suspense } from "react";
import LoginForm from "@/components/admin/LoginForm";

export default function AdminLoginPage() {
  return (
    <div className="adm-login">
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
    </div>
  );
}
