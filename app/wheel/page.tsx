import type { Metadata } from "next";
import Wheel from "./Wheel";
import "./wheel.css";

export const metadata: Metadata = {
  title: "Wave Wheel · Melodrip",
  description: "Learn how each waveform sounds with a glowing memory wheel: learn, remember and guess.",
};

export default function WheelPage() {
  return <Wheel />;
}
