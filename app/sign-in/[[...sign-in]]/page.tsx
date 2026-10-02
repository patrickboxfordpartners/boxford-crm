"use client";

import { useState } from "react";
import { SignIn } from "@clerk/nextjs";

const PHOTOS = [
  "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?q=80&w=2070&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?q=80&w=2074&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1501785888041-af3ef285b470?q=80&w=2070&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1472214103451-9374bd1c798e?q=80&w=2070&auto=format&fit=crop",
];

export default function SignInPage() {
  const [photoIndex] = useState(() =>
    Math.floor(Math.random() * PHOTOS.length)
  );

  return (
    <div className="min-h-screen flex">
      {/* Left */}
      <div className="flex-1 flex items-center justify-center p-8 bg-white">
        <div className="w-full max-w-[400px]">
          <div className="flex justify-center mb-14">
            <img src="/logo-dark.svg" alt="Boxford CRM" className="h-9 w-auto" />
          </div>
          <h1 className="text-[32px] font-bold text-gray-900 tracking-tight mb-2">
            Welcome back
          </h1>
          <p className="text-gray-500 text-[15px] mb-8">
            Multi-workspace CRM for Boxford Partners
          </p>
          <SignIn
            appearance={{
              elements: {
                rootBox: { width: "100%" },
                card: {
                  backgroundColor: "transparent",
                  boxShadow: "none",
                  padding: 0,
                  border: "none",
                },
                formButtonPrimary: {
                  backgroundColor: "#111827",
                  borderRadius: "0.5rem",
                  height: "3rem",
                  fontSize: "15px",
                },
                formFieldInput: {
                  backgroundColor: "#f9fafb",
                  borderColor: "#e5e7eb",
                  borderRadius: "0.5rem",
                  height: "3rem",
                  fontSize: "15px",
                },
                headerTitle: { display: "none" },
                headerSubtitle: { display: "none" },
                footerActionLink: { color: "#111827" },
              },
            }}
          />
          <p className="mt-10 text-xs text-gray-400 text-center">
            By continuing, you agree to our{" "}
            <a href="/privacy" className="underline hover:text-gray-600">
              Privacy Policy
            </a>{" "}
            and{" "}
            <a href="/terms" className="underline hover:text-gray-600">
              Terms of Service
            </a>
            .
          </p>
        </div>
      </div>
      {/* Right */}
      <div className="hidden lg:block flex-1 relative overflow-hidden">
        <img
          src={PHOTOS[photoIndex]}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
      </div>
    </div>
  );
}
