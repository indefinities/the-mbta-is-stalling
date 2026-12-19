import type { Metadata } from "next";
import { Geist_Mono, Inter, Instrument_Serif } from "next/font/google";
import { StopMetricProvider } from "@/components/tools/StopMetric";
import "./globals.css";

// Inter for text, a light italic serif for display headings, a mono face for times.
const inter = Inter({ subsets: ["latin"], axes: ["opsz"], variable: "--font-inter" });
const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
});
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: "MBTA Waiting...",
  description: "How long MBTA subway trains sit at each stop, day by day.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${serif.variable} ${mono.variable}`}>
      {/* Here, not in the page: it keeps what the stop-by-stop chart shows across navigations. */}
      <body>
        <StopMetricProvider>{children}</StopMetricProvider>
      </body>
    </html>
  );
}
