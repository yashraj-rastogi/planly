import Notice from "../../components/notice";
export const metadata = {
  title: "Sign in | Planly",
  description:
    "Google sign-in is coming in Phase 1. For now, try the sample plan on the home page.",
};
export default function Page() {
  return (
    <Notice title="Sign in">
      Google sign-in is coming in Phase 1. For now, try the sample plan on the
      home page.
    </Notice>
  );
}
