// /routes/AppRoutes.jsx
import { Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense } from "react";

// Lazy load components for better performance
const Intro = lazy(() => import("../pages/Intro"));
const Dashboard = lazy(() => import("../pages/Dashboard"));
const Plans = lazy(() => import("../pages/Plans"));
const Threatlog = lazy(() => import("../pages/Threatlog"));
const AutoHeal = lazy(() => import("../pages/AutoHeal"));
const Alerts = lazy(() => import("../pages/Alerts"));
const Reports = lazy(() => import("../pages/Reports"));
const Notification = lazy(() => import("../pages/Notification"));
const Help = lazy(() => import("../pages/Help"));
const Setting = lazy(() => import("../pages/Setting"));
const Buy = lazy(() => import("../pages/Buy"));
const Clients = lazy(() => import("../pages/Clients"));
// AppRoutes.jsx
// ✅ Import legal pages
const PrivacyPolicy = lazy(() => import("../pages/PrivacyPolicy"));
const Terms = lazy(() => import("../pages/Terms"));
const Contact = lazy(() => import("../pages/Contact"));

// A simple protected route wrapper
const ProtectedRoute = ({ children }) => {
  const isAuthenticated = !!localStorage.getItem("token"); // example auth check
  return isAuthenticated ? children : <Navigate to="/login" />;
};



// Loading component for Suspense fallback
const LoadingSpinner = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
  </div>
);

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/Intro" element={<Intro />} />

       {/* ✅ Legal Pages (PUBLIC — no auth needed) */}
      <Route path="/privacy" element={<PrivacyPolicy />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/contact" element={<Contact />} />

      
      <Route path="/dashboard" element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route path="/plans" element={
          <ProtectedRoute>
            <Plans />
          </ProtectedRoute>
        }
      />
      <Route path="/threat-logs" element={
          <ProtectedRoute>
            <Threatlog />
          </ProtectedRoute>
        }
      />
      <Route path="/auto-healing" element={
          <ProtectedRoute>
            <AutoHeal />
          </ProtectedRoute>
        }
      />
      <Route path="/alerts" element={
          <ProtectedRoute>
            <Alerts />
          </ProtectedRoute>
        }
      />
      <Route path="/reports" element={
          <ProtectedRoute>
            <Reports />
          </ProtectedRoute>
        }
      />
      <Route path="/notification" element={
          <ProtectedRoute>
            <Notification />
          </ProtectedRoute>
        }
      />
      <Route path="/help" element={
          <ProtectedRoute>
            <Help />
          </ProtectedRoute>
        }
      />
      <Route path="/settings" element={
          <ProtectedRoute>
            <Setting />
          </ProtectedRoute>
        }
      />
      <Route path="/buy" element={
          <ProtectedRoute>
            <Buy />
          </ProtectedRoute>
        }
      />
      {/* <Route path="/clients" element={
          <ProtectedRoute>
            <Clients />
          </ProtectedRoute>
        }
      /> */}
      {/* Redirect any unknown route to login or main Intro page */}
      <Route path="*" element={<Navigate to="/Intro" />} />
    </Routes>
  );
};

export default AppRoutes;
