import { permanentRedirect } from "next/navigation";

export default function LawsIndex() {
  permanentRedirect("/states");
}
