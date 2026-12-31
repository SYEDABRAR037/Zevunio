export function hasMailpitReceiptForExactRecipient(payload, email, previouslySeenIds = new Set()) {
  if (typeof email !== "string" || email.trim() === "") return false;
  const expected = email.trim().toLowerCase();
  return Array.isArray(payload?.messages) && payload.messages.some((message) =>
    typeof message?.ID === "string" && message.ID.trim() !== "" &&
    !previouslySeenIds.has(message.ID) &&
    Array.isArray(message.To) && message.To.some((recipient) =>
      typeof recipient?.Address === "string" && recipient.Address.trim().toLowerCase() === expected));
}
