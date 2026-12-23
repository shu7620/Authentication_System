/**
 //* Abstraction for sending transactional emails.
 //* Supports:
 //*   - EMAIL_PROVIDER=console  -> Prints emails to terminal (safe for offline/local testing)
 //*   - EMAIL_PROVIDER=brevo    -> Sends real emails via Brevo REST API (HTTPS port 443)
 */
export const sendEmail = async ({ to, subject, text, html }) => {
  const provider = (process.env.EMAIL_PROVIDER || "brevo").toLowerCase();

  //* 1.Local fallback mode (never breaks existing dev workflow)

  if (provider !== "brevo") {
    console.log("\n================ EMAIL DISPATCH (CONSOLE) ================");
    console.log(`To:      ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(`Body:\n${text}`);
    console.log("================================================\n");
    return { delivered: true, provider: "console" };
  }

  //* 2. Validate required Brevo config before making the request
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.EMAIL_FROM_ADDRESS;
  const senderName =
    process.env.EMAIL_FROM_NAME || "CustomAuthSystem";

  if (!apiKey || !senderEmail) {
    throw new Error(
      "Missing BREVO_API_KEY or EMAIL_FROM_ADDRESS in env variables",
    );
  }

  //* 3. call Brevo's transactional email endpoint via built-in fetch
  const payload = {
    sender: {
      name: senderName,
      email: senderEmail,
    },
    to: [{ email: to }],
    subject,
    textContent: text,
    //* If no custom HTML is passed, wrap the plain text safely so links stay readable
    htmlContent:
      html ||
      `<div style="font-family: Arial, sans-serif; line-height: 1.6; color: #222;">
        <p>${String(text || "").replace(/\n/g, "<br/>")}</p>
      </div>`,
  };

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error(`Brevo API error (${response.status}):`, errorBody);
    throw new Error("Failed to send email via Brevo");
  }

  const data = await response.json();
  return { delivered: true, provider: "brevo", messageId: data.messageId };
};
