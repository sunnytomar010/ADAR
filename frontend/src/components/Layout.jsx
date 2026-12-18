import { useState } from "react";
import { Sidebar } from "./Sidebar";
import { Menu } from "lucide-react";


const Layout = ({ children, title }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <section className="min-h-screen w-full flex flex-col relative overflow-x-hidden"
    style={{ backgroundColor: "#F5F5F5" }}>
    
          {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`fixed top-0 left-0 h-full z-50 transform transition-transform duration-300 ease-in-out
          ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} custom913:translate-x-0`}
      >
        <Sidebar />
      </div>

      {/* Main Content */}
      <div
        className={`flex-1 relative z-10 flex flex-col transition-all duration-300
          ${isSidebarOpen ? "custom913:ml-0" : "ml-0 custom913:ml-80"}`}
      >
        {/* Mobile Header */}
        <header className="flex items-center justify-between px-4 py-4 border-b  bg-blue-900 backdrop-blur-md custom913:hidden">
          <button
            onClick={() => setIsSidebarOpen((v) => !v)}
            className="text-purple-100 hover:text-white"
          >
            <Menu className="w-7 h-7" />
          </button>
          <h1 className="text-lg font-semibold text-purple-100">{title || "Dashboard"}</h1>
        </header>

        {/* Page Content */}
        <main className="flex-1 pt-6 px-4 sm:px-6 lg:px-8 space-y-6">
          {children}
        </main>
        
  <footer className="mt-16">
  <div className="pr-4"> {/* 👈 right side gap */}
    
    <div
      className="bg-[#021A54] text-white/80
                 px-6 py-5 
                 rounded-tr-full rounded-br-full"
      style={{ fontFamily: "Chillax", fontWeight: 300 }}
    >
      
      {/* Content */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3 text-sm">
        
        {/* Left */}
        <p>
          © 2026 ADAR. All rights reserved.
        </p>

        {/* Right Links */}
        <div className="flex gap-4">

          <a href="/privacy" className="hover:text-white/90 transition">
            Privacy Policy
          </a>
          <a href="/terms" className="hover:text-white/90 transition">
            Terms
          </a>
          <a href="/contact" className="hover:text-white/90 transition">
            Contact
          </a>
        </div>

      </div>
    </div>

  </div>
</footer>
      </div>
      
    </section>
  );
};

export default Layout;
