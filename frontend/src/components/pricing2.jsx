"use client";
import { ArrowRight, CircleCheck } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "./ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Separator } from "./ui/separator";

const themeMap = {
  plus: {
    bg: "bg-indigo-300",
    text: "text-indigo-900",
    subText: "text-indigo-800",
    button: "bg-indigo-700 text-white hover:bg-white hover:text-indigo-700 border border-indigo-700",
    icon: "text-indigo-900",
    separator: "bg-indigo-400",
  },
  pro: {
    bg: "bg-violet-300",
    text: "text-violet-900",
    subText: "text-violet-800",
    button: "bg-violet-700 text-white hover:bg-white hover:text-violet-700 border border-violet-700",
    icon: "text-violet-900",
    separator: "bg-violet-400",
  },
};

const Pricing2 = ({
  heading = "Choose Plans",
  description = "Upgrade your plans",

  plans = [
    {
      id: "plus",
      name: "Plus+",
      description: "For personal use",
      monthlyPrice: "₹500",
      features: [
        { text: "Monitor 1 website" },
        { text: "Email support alert" },
        { text: "Weekly Backup" },
        { text: "5GB secure storage" },
        { text: "Basic API keys for integration" },
      ],

      button: {
        text: "Purchase",
        url: "/buy",
      },
    },
    {
      id: "pro",
      name: "Pro",
      description: "For professionals",
      monthlyPrice: "₹4077",
      features: [
        { text: "Monitor unlimited websites" },
        { text: "Multi platform alert support" },
        { text: "Daily Backup" },
        { text: "100GB+ secure storage" },
        { text: "24/7 Avialable" },
        { text: "Full API access" },
      ],
      button: {
        text: "Purchase",
        url: "/buy",
      },
    },
  ],
}) => {
  const [isYearly, setIsYearly] = useState(false);
  const navigate = useNavigate();

  const handlePurchase = (url) => {
    navigate(url);
  };

  return (
    <section className="py-10">
      <div className="container">
        <div className="mx-auto flex max-w-5xl flex-col items-center text-center">
          <h2
            className="text-pretty text-4xl lg:text-6xl text-[#053196]"
            style={{ fontFamily: "Chillax", fontWeight: 600 }}
          >
            {heading}
          </h2>
          <p
            className="mt-2 text-md text-[#053196] "
            style={{ fontFamily: "Chillax", fontWeight: 500 }}
          >
            {description}
          </p>

          <div className="mt-6 bg-[#053196] p-1 rounded-full flex w-fit ">
            {/* Monthly */}
            <button
              onClick={() => setIsYearly(false)}
              style={{ fontFamily: "Chillax", fontWeight: 500 }}
              className={`cursor-pointer px-6 py-2 rounded-full text-sm transition-all
      ${
        !isYearly
          ? "bg-white text-[#053196] shadow-md"
          : "text-white hover:text-[#F5F5F5]"
      }`}
            >
              Monthly
            </button>

            {/* Yearly */}
            <button
              onClick={() => setIsYearly(true)}
              style={{ fontFamily: "Chillax", fontWeight: 500 }}
              className={`cursor-pointer px-6 py-2 rounded-full text-sm transition-all
      ${
        isYearly
          ? "bg-white text-[#053196] shadow-md"
          : "text-white hover:text-[#F5F5F5]"
      }`}
            >
              Yearly
            </button>
          </div>
          <div
            className="flex flex-col items-stretch mt-4 gap-6 md:flex-row"
            style={{ fontFamily: "Chillax", fontWeight: 200 }}
          >
            {plans.map((plan) => {
  const theme = themeMap[plan.id];

  return (
    <Card
      key={plan.id}
      className={`flex w-80 flex-col justify-between text-left ${theme.bg}`}
    >
      <CardHeader>
        <CardTitle className={theme.text}>
          <p>{plan.name}</p>
        </CardTitle>

        <p className={`text-sm ${theme.subText}`}>
          {plan.description}
        </p>

        <span className={`text-4xl font-semibold ${theme.text}`}>
          {isYearly
            ? `₹${Number(plan.monthlyPrice.slice(1)) * 12}`
            : plan.monthlyPrice}
        </span>

        <p className={theme.subText}>
          {isYearly ? "Billed annually" : "Billed monthly"}
        </p>
      </CardHeader>

      <CardContent>
        <Separator className={`mb-6 ${theme.separator}`} />

        <ul className="space-y-4">
          {plan.features.map((feature, index) => (
            <li key={index} className="flex items-center gap-2 font-medium">
              <CircleCheck className={`size-4 ${theme.icon}`} />
              <span className={theme.text}>{feature.text}</span>
            </li>
          ))}
        </ul>
      </CardContent>

      <CardFooter className="mt-auto">
       <Button
  onClick={() => handlePurchase(plan.button.url)}
  className={`group relative w-full cursor-pointer overflow-hidden 
  flex items-center justify-center gap-2 
  py-3 
  ${theme.button} transition-all duration-300`}
>
  <span className="transition-all duration-300 group-hover:-translate-x-1">
    {plan.button.text}
  </span>

  <ArrowRight
    className="size-5 absolute right-4 opacity-0 -translate-x-4 
    group-hover:opacity-100 group-hover:translate-x-0 
    transition-all duration-300"
  />
</Button>
      </CardFooter>
    </Card>
  );
})}
          </div>
        </div>
      </div>
    </section>
  );
};

export { Pricing2 };
