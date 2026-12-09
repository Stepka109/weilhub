import { FeedbackForm } from "./feedback-form";
import { PageHeader } from "@/components/ui/misc";

export const metadata = { title: "Problém, nápad, zpětná vazba" };

export default function FeedbackPage() {
  return (
    <>
      <PageHeader
        title="Máte problém, nápad nebo zpětnou vazbu?"
        description="Zprávu uvidí jen administrátoři WeilHubu, i s tvým jménem, abychom se ti mohli ozvat."
      />
      <FeedbackForm />
    </>
  );
}
