import { ConvexClientProvider } from "@/components/providers/convex-client-provider";

type AppLayoutProps = {
  children: React.ReactNode;
};

export default function AppLayout({ children }: AppLayoutProps) {
  return <ConvexClientProvider>{children}</ConvexClientProvider>;
}
