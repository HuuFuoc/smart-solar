/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type SignatoryRequest = {
  /** Format: uuid */
  userId?: string
  title?: string | null
  mandateReference?: string | null
}

export type SignatoryRevokeRequest = {
  reason?: string | null
}
