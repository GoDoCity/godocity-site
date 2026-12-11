/**
 * src/lib/advertiseInquiry.js
 * User-facing messages for advertising inquiry results, keyed by the code
 * functions/api/advertise-inquiry.js returns (JSON `code`, or ?inquiry=<code>
 * on the no-JavaScript redirect). Shared by the function and the page.
 */
export const INQUIRY_MESSAGES = {
  invalid:         "Please check the highlighted fields and try again.",
  name:            "Please enter your full name.",
  business:        "Please enter your business name.",
  email:           "Please enter a valid email address.",
  website:         "Please enter a valid website address, or leave it blank.",
  budget:          "Please choose a budget from the list.",
  interest:        "Please choose interests from the list.",
  tier:            "Please choose a Founding Partner tier from the list.",
  spam:            "Links aren't allowed in the name fields.",
  rate_limited:    "We've received several requests from your connection. Please try again later or email sales@godocity.com.",
  forbidden:       "This form can only be sent from the GoDoCity website.",
  delivery_failed: "We couldn't send your request just now. Please try again or email sales@godocity.com.",
  server:          "Something went wrong on our end. Please try again or email sales@godocity.com.",
};
