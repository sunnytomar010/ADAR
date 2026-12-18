import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Shield,
  Bell,
  HelpCircle,
  LayoutDashboard,
  Settings,
  Wallet,
  Users,
  Menu,
  X,
} from "lucide-react";
import { useUser } from "../lib/UserContext";

const NestedMenu = ({ children, items }) => {
  const [isOpened, setIsOpened] = useState(false);

  return (
    <div>
      <button
        className="group w-full flex items-center justify-between p-2 rounded-lg 
                   text-neutral-100 hover:bg-white hover:text-blue-900 transition-all duration-150"
        onClick={() => setIsOpened((v) => !v)}
      >

         <div className="flex items-center gap-x-2">
          {children}
        </div>

        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className={`w-5 h-5 transition-all duration-150 
            ${isOpened ? "rotate-180" : ""} 
            text-neutral-100 group-hover:text-blue-900`}
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {isOpened && (
        <ul className="mx-4 px-2 border-l border-white/30 text-sm font-medium text-neutral-100">
          {items.map((item, idx) => (
            <li key={idx}>
              <button
                onClick={item.onClick}
                className="group w-full text-left flex items-center gap-x-2 p-2 rounded-lg 
                           text-neutral-100 hover:bg-white hover:text-blue-900 
                           transition-all duration-150"
              >
                <span className="group-hover:text-blue-900">
                  {item.name}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const getRandomColor = (name) => {
  const colors = [
    "bg-red-500",
    "bg-blue-500",
    "bg-green-500",
    "bg-yellow-500",
    "bg-purple-500",
    "bg-pink-500",
    "bg-indigo-500",
    "bg-teal-500",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
};

const Sidebar = () => {
  const { user, logout } = useUser();
  const navigate = useNavigate();
  const profileRef = useRef(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    const handleProfile = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        // Close profile menu if clicked outside
      }
    };
    document.addEventListener("click", handleProfile);
    return () => document.removeEventListener("click", handleProfile);
  }, []);

  // Navigation items
  const navigationForUser = {
    guest: [
      {
        name: "Dashboard",
        icon: (
          <LayoutDashboard className="w-5 h-5 text-neutral-100 group-hover:text-blue-900 group-hover:bg-white transition-colors" />
        ),
        onClick: () => navigate("/dashboard"),
      },
      {
        name: "Plans",
        icon: (
          <Wallet className="w-5 h-5 text-neutral-100 group-hover:text-blue-900 group-hover:bg-white transition-colors" />
        ),
        onClick: () => navigate("/plans"),
      },
    ],
  };

  const navsFooter = [
    {
      onClick: () => navigate("/notification"),
      name: "Notification",
      icon: (
        <Bell className="w-5 h-5 text-neutral-100 group-hover:text-blue-900 group-hover:bg-white transition-colors" />
      ),
    },
    {
      onClick: () => navigate("/help"),
      name: "Help",
      icon: (
        <HelpCircle className="w-5 h-5 text-neutral-100 group-hover:text-blue-900 group-hover:bg-white transition-colors" />
      ),
    },
    {
      onClick: () => navigate("/settings"),
      name: "Settings",
      icon: (
        <Settings className="w-5 h-5 text-neutral-100 group-hover:text-blue-900 group-hover:bg-white transition-colors" />
      ),
    },
  ];

  const nestedNav = [
    { name: "Threat Logs", onClick: () => navigate("/threat-logs") },
    { name: "Auto Heal", onClick: () => navigate("/auto-healing") },
    { name: "Alerts", onClick: () => navigate("/alerts") },
    { name: "Reports", onClick: () => navigate("/reports") },
  ];

  const navigation = user
    ? user.plan === "Hobby Plan"
      ? [...navigationForUser.guest]
      : user.plan === "Pro Plan"
        ? [...navigationForUser.guest]
        : navigationForUser.guest
    : navigationForUser.guest;

  return (
    <>
      {/* Mobile Menu Toggle */}
   <button
  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
  className={`lg:hidden fixed top-4 z-50 p-2 bg-blue-900 text-neutral-50 rounded-lg transition-all duration-300
    ${isSidebarOpen ? "left-70" : "left-4"}
  `}
>
  {isSidebarOpen ? (
    <X className="w-4 h-4" />
  ) : (
    <Menu className="w-4 h-4" />
  )}
</button>

      {/* Sidebar */}
      <nav
        className={`fixed top-0 left-0 z-40 h-full w-80 space-y-8 shadow-lg  transform transition-transform duration-300 ease-in-out ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0 lg:block`}
        style={{
          background: "#021A54",
        }}
      >
        <div className="flex flex-col h-full px-4">
          {/* Profile Section */}
          <div className="h-20 flex items-center pl-2">
            <div className="w-full flex items-center gap-x-4">
              {user ? (
                <div
                  className={`w-8 h-8 rounded-full border-2 border-white/70 flex items-center justify-center text-white font-semibold ${getRandomColor(
                    user.email || 'default',
                  )}`}
                >
                  {(user.email && user.email[0] ? user.email[0].toUpperCase() : (user.name && user.name[0] ? user.name[0].toUpperCase() : 'U'))}
                </div>
              ) : (
                <div className="w-8 h-8 rounded-full border-2 border-white/70 flex items-center justify-center text-white font-semibold">
                  G
                </div>
              )}
              <div>
                <span className="block text-neutral-50 text-sm font-semibold">
                  {user ? (user.firstname && user.lastname ? `${user.firstname} ${user.lastname}` : user.name || user.email || "User") : "Guest User"}
                </span>
                <span className="block mt-px text-neutral-300 group-hover:bg-white group-hover:text-blue-900 text-xs">
                  {user?.plan || "Plan Used"}
                </span>
              </div>
            </div>
          </div>

          {/* Main Navigation */}
          <div className="overflow-auto flex-1">
            <ul className="text-sm font-medium flex-1">
              {navigation.map((item, idx) => (
                <li key={idx}>
                  <button
                    onClick={item.onClick}
                    className="group w-full text-left flex items-center gap-x-2 p-2 rounded-lg 
           text-neutral-100 hover:bg-white hover:text-blue-900
           active:bg-white/20 transition-all duration-150"
                  >
                    <div className="text-neutral-100 group-hover:text-blue-900 transition-colors">
                      {item.icon}
                    </div>
                    <span className="group-hover:text-blue-900 transition-colors">
                      {item.name}
                    </span>
                  </button>
                </li>
              ))}

              {/* Nested Menu */}
              <li>
                <NestedMenu items={nestedNav}>
                  <Shield className="w-5 h-5 text-neutral-100 group-hover:text-blue-900 transition-colors" />
                  <span className="group-hover:text-blue-900 transition-colors">
                    Security
                  </span>
                </NestedMenu>
              </li>
            </ul>
          </div>

          {/* Footer Navigation */}
          <div className="pt-5 mt-2 mb-9 border-t border-neutral-300">
            <ul className="text-sm font-medium">
              {navsFooter.map((item, idx) => (
                <li key={idx}>
                  <button
                    onClick={item.onClick}
                    className="group w-full text-left flex items-center gap-x-2 p-2 rounded-lg 
             text-neutral-100 hover:bg-white hover:text-blue-900 duration-150"
                  >
                    <div className="text-neutral-100 group-hover:text-blue-900 transition-colors">
  {item.icon}
</div>

                    <span className="group-hover:text-blue-900">
                      {item.name}
                    </span>
                  </button>
                </li>
              ))}
              <li>
                <button
                  onClick={() => {
                    logout();
                    navigate("/");
                  }}
                className="group flex items-center gap-x-2 p-2 rounded-lg 
           text-neutral-100 hover:bg-white hover:text-blue-900 
           active:bg-white/20 w-full transition-all duration-150">

                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-5 h-5 text-neutral-100 group-hover:text-blue-900 group-hover:bg-white transition-colors"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M17 16l4-4m0 0l-4-4m4 4H7"
                    />
                  </svg>
                  <span className="group-hover:text-blue-900 transition-colors">
  Logout
</span>
                </button>
              </li>
            </ul>
          </div>
        </div>
      </nav>

      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-30 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
    </>
  );
};

export { Sidebar };
