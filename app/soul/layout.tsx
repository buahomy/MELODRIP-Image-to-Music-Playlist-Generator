import type { Metadata } from "next";
import "./soul.css";

export const metadata: Metadata = {
  title: "Soul · Melodrip",
  description: "Sound therapy: a singing bowl for headaches and an underwater lullaby for sleep.",
};

export default function PresentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
