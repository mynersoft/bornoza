import { RandomVideoCallPage } from "@/features/dashboard/RandomVideoCallPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata(
  "Random Video Call | Bornoza",
  "Connect face-to-face in real time with another online Bornoza student who is free and not in another call."
);

export default function RandomVideoCallRoutePage() {
  return <RandomVideoCallPage />;
}
