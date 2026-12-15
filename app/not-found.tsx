import Notice from "../components/notice";

export const metadata = {
  title: "Not found | planlyyy",
  description: "This planlyyy page could not be found.",
};

export default function NotFound() {
  return (
    <Notice
      title="Page not found"
      secondary={{ href: "/today", label: "Go to Today" }}
    >
      We could not find that page. Return to the home page or open your daily
      plan.
    </Notice>
  );
}
