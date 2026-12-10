import type { Metadata } from "next";
import Lab from "./Lab";
import "./lab.css";

export const metadata: Metadata = {
  title: "Space Lab · Melodrip",
  description: "Play real NASA space sounds with big, simple effects, and ride the Star Coaster.",
};

export default function LabPage() {
  return <Lab />;
}
