import { SignIn } from "@clerk/nextjs";

const appearance = {
  variables: {
    colorPrimary: "#87CEEB",
    colorTextOnPrimary: "#000000",
    colorBackground: "#f5f5f5",
    colorInputBackground: "#ffffff",
    colorInputText: "#000000",
    colorText: "#000000",
    colorTextSecondary: "#444444",
    colorBorder: "#e0e0e0",
    borderRadius: "0.75rem",
  },
  elements: {
    card: "bg-white border border-gray-200",
    headerTitle: "text-black text-2xl font-bold",
    headerSubtitle: "text-gray-600",
    socialButtonsBlockButton:
      "bg-white border border-gray-300 text-black hover:bg-gray-100",
    formFieldInput:
      "bg-white border border-gray-300 text-black rounded-lg",
    formButtonPrimary:
      "bg-sky-400 text-black hover:bg-sky-300 rounded-full",
    footerActionLink: "text-sky-500 hover:text-sky-400",
    dividerLine: "bg-gray-200",
    dividerText: "text-gray-500",
  },
};

export default function SignInPage() {
  return <SignIn appearance={appearance} />;
}