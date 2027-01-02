// The ids must match the room_reports_reason rule in
// database/launch-safety/1-reports-blocks-review.sql.
export const reportReasons: Record<string, string> = {
  inappropriate: "Inappropriate or offensive content",
  not_their_photo: "Uses someone else's photo",
  private_information: "Shows private information, such as an address",
  spam_or_bad_link: "Spam or a suspicious shopping link",
  harassment: "Harassment",
  other: "Something else",
};
