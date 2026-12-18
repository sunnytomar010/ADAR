import React from "react";
import { Sidebar } from "../components/Sidebar";

const Buy = () => {
  return (
    <>
      <section className="min-h-screen min-w-screen relative bg-black">
        {/* Violet Storm Background with Top Glow */}
        <div
          className="absolute inset-0 z-0"
          style={{
            background:
              "radial-gradient(ellipse 100% 100% at 50% 0%, rgba(139, 92, 246, 0.25), transparent 100%), #000000",
          }}
        />
        <div className="flex relative z-10 w-full">
          <Sidebar />
          <main className="flex-1 sm:ml-0 lg:ml-80 pt-20 lg:pt-10 px-6">
            <h1 className="sm:text-3xl md:text-4xl font-semibold text-purple-50">
              Purchase Plan
            </h1>
            <hr className="border-dotted border-purple-200 my-4" />
            <p className="text-purple-200">Redirecting to the buying platform...</p>
            {/* Here you can integrate with Stripe or other payment gateway */}
          </main>
        </div>
      </section>
    </>
  );
};

export default Buy;
