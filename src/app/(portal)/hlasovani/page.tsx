import { redirect } from "next/navigation";

/** Hlasování je nově součástí stránky Oznámení. */
export default function PollsRedirect() {
  redirect("/oznameni#hlasovani");
}
