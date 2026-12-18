import React from "react";
import { cn } from "@/lib/utils";

const Icon = ({ name, className }) => {
  const map = {
    "shield-check": (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    ),

    "lock-closed": (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
        <path d="m4.243 5.21 14.39 12.472" />
      </svg>
    ),

    "exclamation-circle": (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
        <path d="M12 8v4" />
        <path d="M12 16h.01" />
      </svg>
    ),
    clock: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        fill="none"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          d="M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
        />
      </svg>
    ),
  };
  return map[name] || null;
};

// Tailwind gradients
const gradientMap = {
  indigo: "bg-indigo-600",
  green: "bg-gradient-to-br from-green-600 to-green-800",
  red: "bg-gradient-to-br from-red-600 to-red-800",
  purple: "bg-gradient-to-br from-purple-600 to-purple-800",
};

// Matching glow colors for hover (RGBA for box-shadow)
const gradientGlowMap = {
  indigo: "rgba(79, 70, 229, 0.5)",
  green: "rgba(22, 163, 74, 0.5)",
  red: "rgba(220, 38, 38, 0.5)",
  purple: "rgba(139, 92, 246, 0.5)",
};

const SummaryGrid = ({ summaries, borderColor = "border-gray-700" }) => {
  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-8">
      {summaries.map(({ label, value, bgGradient, icon, iconColor, bg }) => (
        <div
          key={label}
          className={cn(
            "flex flex-col justify-between p-5 rounded-2xl border-0 transition-all duration-300 group h-36",
            borderColor,
            bg,
          )}
          style={{
            boxShadow: "0 0 0px transparent",
            transition: "box-shadow 0.3s, transform 0.3s",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.boxShadow = `0 0 20px ${gradientGlowMap[bgGradient] || "rgba(0,0,0,0.2)"}`;
            e.currentTarget.style.transform = "translateY(-5px)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.boxShadow = "0 0 0px transparent";
            e.currentTarget.style.transform = "translateY(0)";
          }}
        >
          <div className="flex items-center justify-between h-full">
            {/* LEFT CONTENT */}
            <div className="flex flex-col justify-between h-full">
              <div
                className="text-4xl font-bold text-[#F5F5F5]"
                style={{ fontFamily: "Chillax", fontWeight: 500 }}
              >
                {value}
              </div>

              <div
                className="text-sm text-[#F5F5F5] mt-2"
                style={{ fontFamily: "Chillax", fontWeight: 500 }}
              >
                {label}
              </div>
            </div>

            {/* ICON */}
            <div
              className={cn(
                "w-14 h-14 rounded-full flex items-center justify-center",
                gradientMap[bgGradient] || "bg-gray-600",
              )}
            >
              <Icon name={icon} className={cn("w-8.5 h-8.5", iconColor)} />
            </div>
          </div>
        </div>
      ))}
    </section>
  );
};

export default SummaryGrid;
