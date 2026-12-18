import React from "react";
import Layout from "../components/Layout";
import { Pricing2 } from "../components/pricing2";

const Plans = () => {
  return (
    <>
      <Layout title="Plan">
        <h1 className="sm:text-3xl md:text-4xl text-[#053196]" style={{ fontFamily: "General", fontWeight: 700 }}>
          Plans & Pricing
        </h1>
         <hr className="border-dotted border-blue-900 my-2" />
        <Pricing2 />
      </Layout>
    </>
  );
};

export default Plans;
