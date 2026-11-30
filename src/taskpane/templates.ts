const premiumIntroduction =
  "The premium quoted is the cost of your cover; however, your direct debit amount may be different depending on ";
const premiumReasons =
  "when your cover started, the timing of your payment cycle, or any changes made to your policy";
const example =
  "For example, if there was a period of cover before your first regular deduction, the direct debit may include an adjustment to bring your payments up to date.";

export const directDebitTemplate = {
  name: "Direct Debit – Difference from Quoted Premium",
  text:
    [
      "Hi,",
      "Thank you for getting in touch.",
      `${premiumIntroduction}${premiumReasons}.`,
      example,
      "Kind regards,",
    ].join("\r\n\r\n") + "\r\n\r\n",
  html: [
    "<p>Hi,</p>",
    "<p>Thank you for getting in touch.</p>",
    `<p>${premiumIntroduction}<strong>${premiumReasons}</strong>.</p>`,
    `<p>${example}</p>`,
    "<p>Kind regards,</p>",
    "<p><br></p>",
  ].join(""),
};
