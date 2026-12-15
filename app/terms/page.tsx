import Notice from "../../components/notice";

export const metadata = {
  title: "Terms | planlyyy",
  description: "Terms of use for planlyyy two-person study accountability.",
};

export default function Page() {
  return (
    <Notice title="Terms">
      planlyyy is a two-person daily study planner provided as-is for personal
      accountability. The landing sample resets on reload. Signed-in plans,
      commitments, reflections and pair data are saved to your Firebase account.
      WhatsApp actions only open a prefilled draft on your device; you choose
      when to send messages. You may unpair or delete your account and stored
      records at any time from Settings.
    </Notice>
  );
}
