import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Input } from '@/atomic/atm.input';
import toast from "react-hot-toast";
import { QrCodeIcon, LockClosedIcon } from "@heroicons/react/24/outline";
import { Button } from "@/atomic/atm.button";

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!email || !password) {
      toast.error("Please enter email and password.");
      return;
    }

    setLoading(true);
    try {
      const user = await login(email, password);
      toast.success(`Welcome back, ${user.name}!`);
      if (user.role === "SUPER_ADMIN") {
        navigate("/admin");
      } else {
        navigate("/dashboard");
      }
    } catch (err: any) {
      const msg = err.message || "Login failed. Please check credentials.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-md bg-surface rounded-2xl shadow-modal border border-theme p-8 space-y-8">
        <div className="text-center space-y-3">
          <div className="inline-flex w-14 h-14 rounded-2xl bg-primary items-center justify-center text-primary-contrast shadow-card font-bold">
            <QrCodeIcon className="w-8 h-8 text-primary-contrast" />
          </div>
          <h2 className="text-2xl font-extrabold text-ink">
            SaaS QR Menu Portal
          </h2>
          <p className="text-sm text-ink-muted">
            Enter your account credentials to access your portal
          </p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-danger-bg/60 border border-danger-border text-danger-text text-xs font-semibold text-center">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <Input
            label="Username or Email"
            type="text"
            placeholder="Username or email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <Input
            label="Password"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <Button
            type="submit"
            variant="primary"
            disabled={loading}
            isLoading={loading}
            className="w-full font-bold"
          >
            {loading ? (
              <span>Signing in...</span>
            ) : (
              <>
                <LockClosedIcon className="w-4 h-4 text-primary-contrast" />
                <span>Sign In to Dashboard</span>
              </>
            )}
          </Button>
        </form>
      </div>
    </div>
  );
};

export default LoginPage;
