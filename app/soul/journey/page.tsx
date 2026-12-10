import type { Metadata } from "next";
import Journey from "./Journey";
import "./journey.css";

export const metadata: Metadata = {
  title: "Train Window · Melodrip",
  description: "Ride past golden hour, still water, deep woods and quiet dawn, each with its own soundscape.",
};

export default function JourneyPage() {
  return <Journey />;
}
