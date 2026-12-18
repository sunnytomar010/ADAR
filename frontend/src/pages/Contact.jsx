import { useState } from "react";
import Layout from "../components/Layout";

const Contact = () => {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    message: ""
  });

  const [toast, setToast] = useState(false);

  // Handle input change
  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  // Handle submit
  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      await fetch("https://formsubmit.co/ajax/katul2469@gmail.com", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(formData)
      });

      // ✅ Show toast
      setToast(true);

      // ✅ Clear form
      setFormData({
        name: "",
        email: "",
        message: ""
      });

      // Auto hide toast
      setTimeout(() => setToast(false), 3000);

    } catch (error) {
      console.error("Error:", error);
    }
  };

  return (
    <Layout title="Contact Us">
      <div className="max-w-3xl mx-auto">

        <h1 className="text-3xl text-[#053196]"
          style={{ fontFamily: "General", fontWeight: 700 }}>
          Contact Us
        </h1>

        <p className="mt-2 text-gray-600"
          style={{ fontFamily: "Chillax" }}>
          Have questions? Reach out to us anytime.
        </p>

        {/* FORM */}
        <form
          onSubmit={handleSubmit}
          className="mt-6 bg-white shadow-lg rounded-2xl p-6 border space-y-4"
        >
          <input
            type="text"
            name="name"
            value={formData.name}
            onChange={handleChange}
            required
            placeholder="Your Name"
            className="w-full p-3 border rounded-lg"
            style={{ fontFamily: "Chillax" }}
          />

          <input
            type="email"
            name="email"
            value={formData.email}
            onChange={handleChange}
            required
            placeholder="Your Email"
            className="w-full p-3 border rounded-lg"
            style={{ fontFamily: "Chillax" }}
          />

          <textarea
            name="message"
            value={formData.message}
            onChange={handleChange}
            required
            placeholder="Your Message"
            rows="4"
            className="w-full p-3 border rounded-lg"
            style={{ fontFamily: "Chillax" }}
          />

          <button
            type="submit"
            className="w-full bg-white text-[#053196] py-3 rounded-lg hover:bg-[#053196] border-2 border-[#053196] hover:text-white transition cursor-pointer"
            style={{ fontFamily: "Chillax", fontWeight: 600 }}
          >
            Send Message
          </button>
        </form>

        {/* TOAST */}
        {toast && (
          <div
          style={{ fontFamily: "Chillax", fontWeight: 600 }}
           className="border-2 border-[#053196] fixed bottom-6 left-1/2 -translate-x-1 bg-white text-[#053196] px-6 py-3 rounded-lg shadow-lg">
            Message sent! We will reach you shortly 🚀
          </div>
        )}

      </div>
    </Layout>
  );
};

export default Contact;