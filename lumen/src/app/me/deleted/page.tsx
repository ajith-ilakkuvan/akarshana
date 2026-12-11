import { StatusScreen } from "@/components/StatusScreen";

export const metadata = { title: "Face data deleted", robots: { index: false, follow: false } };

export default function DeletedPage() {
  return (
    <StatusScreen eyebrow="Done" title="Your face data is deleted">
      Your face template and your private link are gone. You can scan the event QR code again any time if you change your mind.
    </StatusScreen>
  );
}
