"use client";
import { cn } from "@/lib/utils";

// ✅ Helper: decide system status from risk score
function getSystemStatus(riskScore) {
  if (riskScore < 20) {
    return { status: "Secure", level: "secure" };
  } else if (riskScore <= 60) {
    return { status: "Moderate", level: "moderate" };
  } else {
    return { status: "Critical", level: "critical" };
  }
}

function BentoGrid({ items = itemsSample }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 max-w-7xl mx-auto cursor-pointer">
      {items.map((item, index) => {
        // ✅ Auto-derive systemStatus from riskScore if available
        let systemStatusLevel = item.systemStatusLevel;
        if (item.title === "System Status" && typeof item.riskScore === "number") {
          const { level } = getSystemStatus(item.riskScore);
          systemStatusLevel = level;
        }

        return (
          <div
            key={index}
            className={cn(
              "group relative p-4 rounded-xl overflow-hidden transition-all duration-300",
              "border border-gray-100/80",
              item.bgColor || "bg-white",
              item.darkBgColor ? `dark:${item.darkBgColor}` : "dark:bg-black",
              "hover:shadow-[0_2px_12px_rgba(0,0,0,0.03)] dark:hover:shadow-[0_2px_12px_rgba(255,255,255,0.03)]",
              "hover:-translate-y-0.5 will-change-transform",
              item.colSpan || "col-span-1",
              item.colSpan === 2 ? "md:col-span-2" : "",
              item.colSpan === 3 ? "md:col-span-3" : "",
              {
                "shadow-[0_2px_12px_rgba(0,0,0,0.03)] -translate-y-0.5":
                  item.hasPersistentHover,
                "dark:shadow-[0_2px_12px_rgba(255,255,255,0.03)]":
                  item.hasPersistentHover,
              }
            )}
          >
            <div
              className={`absolute inset-0 ${
                item.hasPersistentHover
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-100"
              } transition-opacity duration-300`}
            >
              <div
                className="absolute inset-0
                  bg-[radial-gradient(circle_at_center,#F9FAFB_1px,transparent_1px)]
                  dark:bg-[radial-gradient(circle_at_center,#F9FAFB_1px,transparent_1px)]
                  bg-[length:4px_4px]"
              />
            </div>

            <div className="relative flex flex-col space-y-3">
              <div className="space-y-2">
                <h3 className="font-medium text-gray-900 dark:text-gray-100 tracking-tight text-xl">
                  {item.title}
                </h3>
              </div>

              <div className="flex items-center justify-start space-x-2">
                <div
                  className={cn(
                    "w-12 h-12 rounded-lg flex items-center justify-center group-hover:bg-gradient-to-br transition-all duration-300",
                    item.iconBgColor || "bg-black/5",
                    item.iconDarkBgColor ? `dark:${item.iconDarkBgColor}` : "dark:bg-white/10"
                  )}
                >
                  {item.icon}
                </div>
                <span className="text-[15px] text-gray-500 dark:text-gray-400 font-normal">
                  {item.meta}
                </span>
              </div>

              <p className="text-sm text-gray-600 dark:text-gray-300 leading-snug font-[425]">
                {item.description}
              </p>

              {/* ✅ Auto progress bar controlled by riskScore */}
              {item.title === "System Status" && (
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="text-red-600 font-semibold">Critical</span>
                    <span className="text-amber-600 font-semibold">Moderate</span>
                    <span className="text-green-600 font-semibold">Secure</span>
                  </div>
                  <div className="relative h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                    <div
                      className={`absolute left-0 top-0 h-full transition-all duration-500 ${
                        systemStatusLevel === "critical"
                          ? "w-1/3 bg-red-500"
                          : systemStatusLevel === "moderate"
                          ? "w-2/3 bg-yellow-500"
                          : systemStatusLevel === "secure"
                          ? "w-full bg-green-500"
                          : "w-0"
                      }`}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between mt-2">
                <div className="flex items-center space-x-2 text-xs text-gray-500 dark:text-gray-400">
                  {item.tags?.map((tag, i) => (
                    <span
                      key={i}
                      className="px-2 py-1 rounded-md bg-black/5 dark:bg-white/10 backdrop-blur-sm transition-all duration-200 hover:bg-black/10 dark:hover:bg-white/20"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
                <span className="text-xs text-gray-500 dark:text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity">
                  {item.cta || "View →"}
                </span>
              </div>
            </div>

            <div
              className={`absolute inset-0 -z-10 rounded-xl p-px bg-gradient-to-br from-transparent via-gray-100/50 to-transparent dark:via-white/10 ${
                item.hasPersistentHover
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-100"
              } transition-opacity duration-300`}
            />
          </div>
        );
      })}
    </div>
  );
}

export { BentoGrid };
