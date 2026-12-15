export const phonePattern = /^[1-9][0-9]{7,14}$/;
export function draftUrl(number: string, text: string, origin: string) {
  const phone = phonePattern.test(number) ? number : "";
  return (
    "https://wa.me/" +
    phone +
    "?text=" +
    encodeURIComponent(text + "\n\n" + origin + "/partner")
  );
}
