import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUser } from "../lib/UserContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

const API_BASE_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";


export default function AuthForm({ onClose }) {
  const [isLogin, setIsLogin] = useState(true); // false = signup || true = signin
  const [firstname, setFirstname] = useState("");
  const [lastname, setLastname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { login } = useUser();
  const navigate = useNavigate();



  const handleSubmit = async (e) => {
    e.preventDefault();

    const payload = isLogin
      ? { email, password }
      : { firstname, lastname, email, password };

    try {
      const endpoint = isLogin ? "/api/auth/login" : "/api/auth/signup";
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

     if (!response.ok) {
  toast.error(data.message);
  console.log("Response status:", response.status);
console.log("Response body:", data);
  return;

      }

      if (isLogin) {
        // Save user + token
        login(data.user, data.token);
        // Persist JWT for authenticated API calls (e.g., notifications)
        try { localStorage.setItem('token', data.token); } catch (_) {}
        onClose?.();
        navigate("/dashboard");
      } else {
        toast.success("Signup successful, please login");
        setIsLogin(true);
      }
    } catch (error) {
      console.error(`${isLogin ? "Login" : "Signup"} error:`, error);
      toast.error(`${isLogin ? "Login" : "Signup"} failed`);
    }
  };

  return (
    <section className="flex min-h-screen px-4 py-16 md:py-32 dark:bg-transparent">
      <form
        onSubmit={handleSubmit}
        className="relative bg-card m-auto w-full max-w-sm rounded-lg border p-0.5 shadow-md dark:[--color-muted:var(--color-zinc-900)]"
      >
        {/* Close Button inside form */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 text-gray-500 hover:text-gray-700 z-50"
        >
          ✕
        </button>

        <div className="p-8 pb-6">
          <h1 className="mb-1 mt-4 text-xl font-semibold">
            {isLogin ? "Sign In to ADAR" : "Create an ADAR Account"}
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {isLogin
              ? "Welcome back! Please sign in to continue."
              : "Welcome! Create an account to get started."}
          </p>

          {/* Social Buttons */}
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              className="flex items-center justify-center gap-2"
              onClick={() => window.location.href = `${API_BASE_URL}/api/auth/google`}
            >
              {/* Google Icon */}
              <svg xmlns="http://www.w3.org/2000/svg" width="0.98em" height="1em" viewBox="0 0 256 262">
                <path fill="#4285f4" d="M255.878 133.451c0-10.734-.871-18.567-2.756-26.69H130.55v48.448h71.947c-1.45 12.04-9.283 30.172-26.69 42.356l-.244 1.622l38.755 30.023l2.685.268c24.659-22.774 38.875-56.282 38.875-96.027"/>
                <path fill="#34a853" d="M130.55 261.1c35.248 0 64.839-11.605 86.453-31.622l-41.196-31.913c-11.024 7.688-25.82 13.055-45.257 13.055c-34.523 0-63.824-22.773-74.269-54.25l-1.531.13l-40.298 31.187l-.527 1.465C35.393 231.798 79.49 261.1 130.55 261.1"/>
                <path fill="#fbbc05" d="M56.281 156.37c-2.756-8.123-4.351-16.827-4.351-25.82c0-8.994 1.595-17.697 4.206-25.82l-.073-1.73L15.26 71.312l-1.335.635C5.077 89.644 0 109.517 0 130.55s5.077 40.905 13.925 58.602z"/>
                <path fill="#eb4335" d="M130.55 50.479c24.514 0 41.05 10.589 50.479 19.438l36.844-35.974C195.245 12.91 165.798 0 130.55 0C79.49 0 35.393 29.301 13.925 71.947l42.211 32.783c10.59-31.477 39.891-54.251 74.414-54.251"/>
              </svg>
              <span>Google</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              className="flex items-center justify-center gap-2"
            >
              {/* Microsoft Icon */}
              <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 256 256">
                <path fill="#f1511b" d="M121.666 121.666H0V0h121.666z"/>
                <path fill="#80cc28" d="M256 121.666H134.335V0H256z"/>
                <path fill="#00adef" d="M121.663 256.002H0V134.336h121.663z"/>
                <path fill="#fbbc09" d="M256 256.002H134.335V134.336H256z"/>
              </svg>
              <span>Microsoft</span>
            </Button>
          </div>

          <hr className="my-4 border-dashed" />

          <div className="space-y-5">
            {/* Show first/last name only for signup */}
            {!isLogin && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="firstname" className="block text-sm">
                    Firstname
                  </Label>
                  <Input
                    type="text"
                    id="firstname"
                    value={firstname}
                    onChange={(e) => setFirstname(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastname" className="block text-sm">
                    Lastname
                  </Label>
                  <Input
                    type="text"
                    id="lastname"
                    value={lastname}
                    onChange={(e) => setLastname(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="email" className="block text-sm">
                Email
              </Label>
              <Input
                type="email"
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="pwd" className="text-sm">
                Password
              </Label>
              <Input
                type="password"
                id="pwd"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button className="w-full" type="submit">
              {isLogin ? "Sign In" : "Continue"}
            </Button>
          </div>
        </div>

        {/* Toggle Section */}
        <div className="bg-muted rounded-b-lg border-t p-3">
          <p className="text-center text-sm">
            {isLogin ? (
              <>
                Don’t have an account?
                <Button
                  variant="link"
                  className="px-2"
                  onClick={() => setIsLogin(false)}
                >
                  Sign Up
                </Button>
              </>
            ) : (
              <>
                Already have an account?
                <Button
                  variant="link"
                  className="px-2"
                  onClick={() => setIsLogin(true)}
                >
                  Sign In
                </Button>
              </>
            )}
          </p>
        </div>
      </form>
    </section>
  );
}
