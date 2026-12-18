import Layout from "../components/Layout";

const Terms = () => {
  return (
    <Layout title="Terms & Conditions">
      <div className="max-w-5xl mx-auto space-y-6">

        <h1 className="text-3xl text-[#053196]"
          style={{ fontFamily: "General", fontWeight: 700 }}>
          Terms & Conditions
        </h1>

        <p style={{ fontFamily: "Chillax" }}>
          By using our platform, you agree to comply with the following terms.
        </p>

        <section>
          <h2 style={{ fontFamily: "General" }} className="text-xl text-blue-900">
            Usage Policy
          </h2>
          <p style={{ fontFamily: "Chillax" }}>
            You must not misuse the platform or attempt unauthorized access.
          </p>
        </section>

        <section>
          <h2 style={{ fontFamily: "General" }} className="text-xl text-blue-900">
            Security
          </h2>
          <p style={{ fontFamily: "Chillax" }}>
            Users are responsible for maintaining account security.
          </p>
        </section>

        <section>
          <h2 style={{ fontFamily: "General" }} className="text-xl text-blue-900">
            Limitation of Liability
          </h2>
          <p style={{ fontFamily: "Chillax" }}>
            We are not liable for damages arising from misuse of services.
          </p>
        </section>

      </div>
    </Layout>
  );
};

export default Terms;