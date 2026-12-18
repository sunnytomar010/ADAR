import AppRoutes from "./routes/AppRoutes";
import { UserProvider } from "./lib/UserContext";
import ErrorBoundary from "./components/ErrorBoundary";
import { Toaster } from "sonner";

const App = () => {
  return (
    <ErrorBoundary>
      <UserProvider>
        <AppRoutes />
        <Toaster
          position="bottom-right"
          richColors
          closeButton
          expand={true}
          visibleToasts={4}
        />
      </UserProvider>
    </ErrorBoundary>
  );
};

export default App;
