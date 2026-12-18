import Layout from "../components/Layout";

const PrivacyPolicy = () => {
  return (
    <Layout title="Privacy Policy">
      <div className="max-w-5xl mx-auto space-y-6">

        <h1 className="text-3xl text-[#053196]"
          style={{ fontFamily: "General", fontWeight: 700 }}>
          Privacy Policy
        </h1>

        <p className="text-gray-700"
          style={{ fontFamily: "Chillax", fontWeight: 500 }}>
          We respect your privacy and are committed to protecting your personal data.
          This Privacy Policy explains how we collect, use, and safeguard your information.
        </p>

        <section>
          <h2 className="text-xl text-blue-900"
            style={{ fontFamily: "General", fontWeight: 600 }}>
            Information We Collect
          </h2>
          <p style={{ fontFamily: "Chillax" }}>
            We collect personal information such as name, email, and system usage data.
          </p>
        </section>

        <section>
          <h2 className="text-xl text-blue-900"
            style={{ fontFamily: "General", fontWeight: 600 }}>
            How We Use Data
          </h2>
          <ul className="list-disc ml-5"
            style={{ fontFamily: "Chillax" }}>
            <li>Improve security systems</li>
            <li>Provide services</li>
            <li>Monitor threats</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl text-blue-900"
            style={{ fontFamily: "General", fontWeight: 600 }}>
            Data Protection
          </h2>
          <p style={{ fontFamily: "Chillax" }}>
            We use encryption and secure storage practices to protect your data.
          </p>
        </section>

        <section>
          <h2 className="text-xl text-blue-900"
            style={{ fontFamily: "General", fontWeight: 600 }}>
            Your Rights
          </h2>
          <p style={{ fontFamily: "Chillax" }}>
            You may request access, correction, or deletion of your data at any time.
          </p>
        </section>

      </div>
    </Layout>
  );
};

export default PrivacyPolicy;