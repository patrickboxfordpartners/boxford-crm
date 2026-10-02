"use client";

import { SignIn } from "@clerk/nextjs";
import { useUnsplashPhoto } from "@/hooks/useUnsplashPhoto";

export default function SignInPage() {
  const photo = useUnsplashPhoto();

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
          src={photo.url}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute bottom-4 right-4 text-white/70 text-xs">
          Photo by{" "}
          <a href={photo.photographerUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
            {photo.photographer}
          </a>
          {" "}on{" "}
          <a href="https://unsplash.com?utm_source=boxford&utm_medium=referral" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
            Unsplash
          </a>
        </div>
      </div>
    </div>
  );
}
