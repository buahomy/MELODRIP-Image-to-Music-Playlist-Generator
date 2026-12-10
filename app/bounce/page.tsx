import type { Metadata } from "next";
import Bounce from "./Bounce";
import "./bounce.css";

export const metadata: Metadata = {
  title: "Bounce · Melodrip",
  description: "Glowing balls bounce inside an ellipse, multiply, and always meet again. Every bounce is a note.",
};

export default function BouncePage() {
  return <Bounce />;
}
