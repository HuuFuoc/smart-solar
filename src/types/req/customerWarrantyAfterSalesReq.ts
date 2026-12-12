/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type ReturnAcknowledgementRequest = {
  note?: string | null
}

export type ReturnBookingRequest = {
  pickupItemIds?: string[] | null
  /** Format: date-time */
  preferredStartsAt?: string | null
  note?: string | null
}
