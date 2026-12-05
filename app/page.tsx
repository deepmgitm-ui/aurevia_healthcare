import StaticHtmlPage from "./static-html-page";
import { pageMetadata } from "@/lib/seo";

export const metadata = {
  ...pageMetadata({
    title: "Healthcare guidance for your next step",
    description: "Explore treatment pathways and get help coordinating specialist consultations and hospital care across India.",
    path: "/",
  }),
  verification: {
    other: { "facebook-domain-verification": "sxf6lyxcfputwb6n74wmn3zs7sn396" },
  },
};

export default function Home() {
  return <StaticHtmlPage fileName="index.html" />;
}
