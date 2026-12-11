import Link from "next/link";
import { StatusScreen } from "@/components/StatusScreen";

export default function NotFound() {
  return (
    <StatusScreen eyebrow="404" title="Nothing here">
      <Link href="/" className="text-accent underline-offset-4 hover:underline">Go to the home page</Link>
    </StatusScreen>
  );
}
