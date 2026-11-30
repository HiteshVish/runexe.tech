import { Suspense } from "react";
import LoginForm from "@/components/admin/LoginForm";

export default function AdminLoginPage() {
  return (
    <div className="adm-login">
      <Suspense fallback={<div className="adm-card adm-login-card">Loading…</div>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}