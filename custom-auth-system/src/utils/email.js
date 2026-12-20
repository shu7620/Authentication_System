/**
 * Abstraction for sending transactional emails.
 * In development, prints the email and link to the terminal.
 */
export const sendEmail = async ({ to, subject, text }) => {
  console.log("\n================ EMAIL DISPATCH ================");
  console.log(`To:      ${to}`);
  console.log(`Subject: ${subject}`);
  console.log(`Body:\n${text}`);
  console.log("================================================\n");
};