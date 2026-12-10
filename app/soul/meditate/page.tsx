import type { Metadata } from "next";
import Meditate from "./Meditate";
import "./meditate.css";

export const metadata: Metadata = {
  title: "Meditation Space · Melodrip",
  description: "Choose your intentions and settle into 432 to 528 Hz tones among glittering stars.",
};

export default function MeditatePage() {
  return <Meditate />;
}
