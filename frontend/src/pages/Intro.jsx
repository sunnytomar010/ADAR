import { useState } from "react";
import Hero from "../components/neural-network-hero";
import AuthForm from "../components/AuthForm"; // This will be shown as modal

const Intro = () => {
  const [showForm, setShowForm] = useState(false);

  return (
    <div className="w-screen h-screen flex flex-col relative">
      <Hero
        title="ADAR Corp."
        description="ADAR (Advanced Digital Assurance & Recovery) is a next-generation AI-driven platform that combines proactive security, smart monitoring, and rapid recovery in one unified solution."
        badgeText="Websites Security Solutions"
        badgeLabel="New"
        ctaButtons={[
          {
            text: "Get started",
            primary: true,
            onClick: () => setShowForm(true), // open modal
          },
          { text: "Learn More", href: "#learnMore" },
        ]}
        microDetails={["Future ready", "Tight tracking", "Full recovery"]}
      />

      {/* Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex justify-center items-center z-50">
          <div className="dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-md p-6">
            {/* Render Login Page */}
            <AuthForm onClose={() => setShowForm(false)} />
          </div>
        </div>
      )}
    </div>
  );
};

export default Intro;
