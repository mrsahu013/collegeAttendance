// lib/accountDeletion.js
// How long a person has to change their mind after asking to delete the account.
export const DELETE_AFTER_DAYS = 7;
export const DAY_MS = 24 * 60 * 60 * 1000;

// When the server will delete the account (milliseconds)
export const deletionTime = (requestedAt) =>
  Number(requestedAt) + DELETE_AFTER_DAYS * DAY_MS;

export const formatDeletionDate = (requestedAt) =>
  new Date(deletionTime(requestedAt)).toLocaleDateString([], {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
