import type { Metadata } from "next";
import Study from "./Study";
import "./study.css";

export const metadata: Metadata = {
  title: "Reading Room · Melodrip",
  description: "Study in a grand gothic reading room with library ambience, focus beats and a study timer.",
};

export default function StudyPage() {
  return <Study />;
}
